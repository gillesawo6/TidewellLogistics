import Link from "next/link";
import { AlertTriangle, Clock, FileText, Inbox, MapPin, PauseCircle, CalendarX } from "lucide-react";
import { PageTitle } from "@/components/app/AppShell";
import { BarSeries, HBars, TooFew } from "@/components/admin/Charts";
import { ShipmentChip, QuoteChip } from "@/components/ui/Status";
import { requireStaffPage } from "@/lib/server/auth";
import { loadOpsRows, type OpsRow } from "@/lib/server/ops";
import { adminDb } from "@/lib/firebase/admin";
import { can } from "@/lib/rbac";
import { STATUS_GROUPS, STATUS_GROUP_LABEL, isOpenStatus, type QuoteStatus, type StatusGroup } from "@/lib/domain";
import { auditHref, describeAudit } from "@/lib/activity";
import { fmtDate, fmtDateTime, fmtMoney } from "@/lib/site";

export const metadata = { title: "Operations" };

const RANGES = { "30": 30, "90": 90, "365": 365 } as const;
type Range = keyof typeof RANGES;

type QuoteLite = { id: string; reference: string; status: QuoteStatus; createdAt: string; name: string; quotation?: { total: number; currency: string } };
type MsgLite = { id: string; status: string; createdAt: string; name: string; category: string };

export default async function AdminHome({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  const s = await requireStaffPage();
  const role = s.profile.role;
  const sp = await searchParams;
  const range: Range = sp.range && sp.range in RANGES ? (sp.range as Range) : "90";
  const days = RANGES[range];
  const since = new Date(Date.now() - days * 864e5).toISOString();
  const db = adminDb();
  const canShip = can(role, "shipments.view");
  const canQuotes = can(role, "quotes.view");
  const canMsgs = can(role, "messages.view");
  const canAudit = can(role, "audit.view");

  const [ops, quoteSnap, msgSnap, auditSnap, eventAudit] = await Promise.all([
    canShip ? loadOpsRows() : Promise.resolve({ rows: [] as OpsRow[], capped: false }),
    canQuotes ? db.collection("quotes").select("reference", "status", "createdAt", "contact.name", "quotation.total", "quotation.currency").orderBy("createdAt", "desc").limit(2000).get() : Promise.resolve(null),
    canMsgs ? db.collection("messages").select("status", "createdAt", "name", "category").orderBy("createdAt", "desc").limit(500).get() : Promise.resolve(null),
    canAudit ? db.collection("auditLogs").orderBy("at", "desc").limit(25).get() : Promise.resolve(null),
    canAudit ? db.collection("auditLogs").where("at", ">=", since).orderBy("at", "desc").select("action", "at").limit(5000).get() : Promise.resolve(null),
  ]);
  const rows = ops.rows;
  const quotes: QuoteLite[] = (quoteSnap?.docs ?? []).map((d) => ({ id: d.id, reference: d.get("reference"), status: d.get("status"), createdAt: d.get("createdAt"), name: d.get("contact.name") ?? "", quotation: d.get("quotation") }));
  const msgs: MsgLite[] = (msgSnap?.docs ?? []).map((d) => ({ id: d.id, status: d.get("status"), createdAt: d.get("createdAt"), name: d.get("name") ?? "", category: d.get("category") ?? "" }));

  /* ── KPIs ── */
  const count = (g: StatusGroup) => rows.filter((r) => r.group === g).length;
  const open = rows.filter((r) => isOpenStatus(r.status)).length;
  const attention = rows.filter((r) => r.attention);
  const pendingQuotes = quotes.filter((q) => q.status === "submitted" || q.status === "in_review");
  const newMsgs = msgs.filter((m) => m.status === "new");

  /* ── Attention centre ── */
  type Item = { key: string; p: 1 | 2 | 3; icon: React.ReactNode; ref: string; what: string; status: React.ReactNode; last: string; action: string; href: string };
  const items: Item[] = [];
  const twoDays = Date.now() - 2 * 864e5;
  for (const r of rows) {
    const base = { ref: r.trackingNumber, status: <ShipmentChip status={r.status} />, last: r.lastEventAt, href: `/admin/shipments/${r.id}` };
    if (r.status === "exception") items.push({ ...base, key: `x${r.id}`, p: 1, icon: <AlertTriangle className="size-4 text-danger" />, what: r.exceptionNote ?? "Delay or exception reported", action: "Resolve and post an update" });
    else if (r.overdue) items.push({ ...base, key: `o${r.id}`, p: 1, icon: <CalendarX className="size-4 text-danger" />, what: `Past its ETA of ${fmtDate(r.estimatedDelivery)}`, action: "Confirm status or revise ETA" });
    else if (r.status === "on_hold") items.push({ ...base, key: `h${r.id}`, p: 2, icon: <PauseCircle className="size-4 text-warn" />, what: r.exceptionNote ?? "On hold", action: "Release or cancel" });
    else if (r.stale) items.push({ ...base, key: `s${r.id}`, p: 2, icon: <Clock className="size-4 text-warn" />, what: `No tracking update since ${fmtDate(r.lastEventAt)}`, action: "Post a tracking update" });
    else if (r.incomplete.length) items.push({ ...base, key: `i${r.id}`, p: 3, icon: <MapPin className="size-4 text-muted" />, what: `Missing ${r.incomplete.join(", ")}`, action: "Complete the record" });
  }
  for (const q of pendingQuotes.filter((q) => q.status === "submitted")) {
    const old = new Date(q.createdAt).getTime() < twoDays;
    items.push({ key: `q${q.id}`, p: old ? 2 : 3, icon: <FileText className={`size-4 ${old ? "text-warn" : "text-muted"}`} />, ref: q.reference, what: `Quote request from ${q.name}${old ? ", waiting over 48 hours" : ""}`, status: <QuoteChip status={q.status} />, last: q.createdAt, action: "Review and price", href: `/admin/quotes/${q.id}` });
  }
  for (const m of newMsgs) items.push({ key: `m${m.id}`, p: 3, icon: <Inbox className="size-4 text-muted" />, ref: "Enquiry", what: `${m.name}: ${m.category}`, status: <span className="chip chip-accent">New</span>, last: m.createdAt, action: "Reply and mark handled", href: `/admin/messages/${m.id}` });
  items.sort((a, b) => a.p - b.p || a.last.localeCompare(b.last));

  /* ── Activity: audit log plus incoming requests, merged by time ── */
  type Act = { key: string; at: string; text: string; who: string; href: string | null };
  const acts: Act[] = [
    ...(auditSnap?.docs ?? []).map((d) => ({ key: `a${d.id}`, at: d.get("at"), text: describeAudit(d.get("action"), d.get("details")), who: d.get("actorEmail") ?? "system", href: auditHref(d.get("target")) })),
    ...quotes.slice(0, 10).map((q) => ({ key: `q${q.id}`, at: q.createdAt, text: `Quote request ${q.reference} received`, who: q.name, href: `/admin/quotes/${q.id}` })),
    ...msgs.slice(0, 10).map((m) => ({ key: `m${m.id}`, at: m.createdAt, text: `Enquiry received: ${m.category}`, who: m.name, href: `/admin/messages/${m.id}` })),
  ].filter((a) => a.at).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 18);

  /* ── Analytics over the selected range ── */
  const monthly = days > 120;
  const buckets = makeBuckets(days, monthly);
  const bucketOf = (iso: string) => buckets.findIndex((b, i) => iso >= b.start && (i === buckets.length - 1 || iso < buckets[i + 1].start));
  const tally = (dates: string[]) => {
    const v = buckets.map(() => 0);
    dates.forEach((d) => { const i = bucketOf(d); if (i >= 0) v[i]++; });
    return buckets.map((b, i) => ({ label: b.label, value: v[i] }));
  };
  const inRange = rows.filter((r) => r.createdAt >= since);
  const shipSeries = tally(inRange.map((r) => r.createdAt));
  const quoteSeries = tally(quotes.filter((q) => q.createdAt >= since).map((q) => q.createdAt));
  const updateSeries = eventAudit ? tally(eventAudit.docs.filter((d) => d.get("action") === "shipment.event").map((d) => d.get("at"))) : null;
  const groupData = (Object.keys(STATUS_GROUPS) as StatusGroup[]).map((g) => ({ key: g, label: STATUS_GROUP_LABEL[g], value: inRange.filter((r) => r.group === g).length, tone: g === "delayed" ? "bg-danger" : g === "delivered" ? "bg-ok" : g === "on_hold" ? "bg-warn" : g === "cancelled" ? "bg-muted" : "bg-ink" }));
  const timed = inRange.filter((r) => r.deliveredAt && r.estimatedDelivery);
  const onTime = timed.filter((r) => r.deliveredAt!.slice(0, 10) <= r.estimatedDelivery!.slice(0, 10)).length;
  const lanes = new Map<string, { label: string; value: number; key: string }>();
  inRange.forEach((r) => {
    const k = `${r.origin.countryCode}>${r.destination.countryCode}`;
    const cur = lanes.get(k) ?? { key: k, label: `${r.origin.countryName || "?"} → ${r.destination.countryName || "?"}`, value: 0 };
    cur.value++;
    lanes.set(k, cur);
  });
  const topLanes = [...lanes.values()].sort((a, b) => b.value - a.value).slice(0, 6);
  const revenue = new Map<string, number>();
  quotes.filter((q) => (q.status === "accepted" || q.status === "booked") && q.quotation && q.createdAt >= since).forEach((q) => revenue.set(q.quotation!.currency, (revenue.get(q.quotation!.currency) ?? 0) + q.quotation!.total));

  const kpis: { label: string; value: number; href: string; tone?: string; show: boolean }[] = [
    { label: "Total shipments", value: rows.length, href: "/admin/shipments", show: canShip },
    { label: "Open", value: open, href: "/admin/shipments?status=open", show: canShip },
    { label: "Awaiting dispatch", value: count("awaiting_dispatch"), href: "/admin/shipments?status=awaiting_dispatch", show: canShip },
    { label: "In transit", value: count("in_transit"), href: "/admin/shipments?status=in_transit", show: canShip },
    { label: "Delivered", value: count("delivered"), href: "/admin/shipments?status=delivered", show: canShip },
    { label: "Delayed", value: count("delayed"), href: "/admin/shipments?status=delayed", tone: count("delayed") ? "text-danger" : undefined, show: canShip },
    { label: "On hold", value: count("on_hold"), href: "/admin/shipments?status=on_hold", tone: count("on_hold") ? "text-warn" : undefined, show: canShip },
    { label: "Cancelled", value: count("cancelled"), href: "/admin/shipments?status=cancelled", show: canShip },
  ];
  const work: typeof kpis = [
    { label: "Need attention", value: attention.length, href: "/admin/shipments?status=attention", tone: attention.length ? "text-accent" : undefined, show: canShip },
    { label: "Pending quote requests", value: pendingQuotes.length, href: "/admin/quotes?status=submitted", show: canQuotes },
    { label: "New enquiries", value: newMsgs.length, href: "/admin/messages?status=new", show: canMsgs },
  ];

  return (
    <>
      <PageTitle
        title="Operations"
        lead={<>Figures from the database as of {fmtDateTime(new Date().toISOString())}. Reload for the latest.</>}
        actions={<>{can(role, "shipments.create") && <Link href="/admin/shipments/new" className="btn btn-primary">New shipment</Link>}{canShip && <Link href="/admin/map" className="btn btn-secondary">Operations map</Link>}</>}
      />

      <section aria-label="Key figures" className="card grid overflow-hidden sm:grid-cols-[1fr_auto]">
        <dl className="grid grid-cols-2 divide-line sm:grid-cols-4 xl:grid-cols-8 [&>a]:border-b [&>a]:border-r [&>a]:border-line">
          {kpis.filter((k) => k.show).map((k) => <Kpi key={k.label} {...k} />)}
        </dl>
        <dl className="grid grid-cols-3 bg-surface-2/50 sm:w-[340px] sm:grid-cols-1 xl:w-[300px] [&>a]:border-b [&>a]:border-line">
          {work.filter((k) => k.show).map((k) => <Kpi key={k.label} {...k} />)}
        </dl>
      </section>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.45fr_1fr]">
        <section className="card p-5 sm:p-6" aria-labelledby="att-h">
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="att-h" className="font-semibold">Needs attention <span className="t-num ml-1 text-muted">{items.length}</span></h2>
            {canShip && <Link href="/admin/shipments?status=attention" className="link-u text-sm">All flagged shipments</Link>}
          </div>
          {items.length === 0 ? <p className="t-small mt-4">Nothing needs attention right now.</p> : (
            <ul className="mt-3 divide-y divide-line">
              {items.slice(0, 14).map((it) => (
                <li key={it.key}>
                  <Link href={it.href} className="grid grid-cols-[20px_1fr] gap-3 py-3 hover:bg-surface-2/40 sm:grid-cols-[20px_1fr_auto]">
                    <span className="mt-0.5" aria-hidden>{it.icon}</span>
                    <span className="min-w-0">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className={`text-[0.65rem] font-bold uppercase tracking-[0.08em] ${it.p === 1 ? "text-danger" : it.p === 2 ? "text-warn" : "text-muted"}`}>P{it.p}</span>
                        <span className="t-mono text-sm font-medium">{it.ref}</span>
                        {it.status}
                      </span>
                      <span className="mt-0.5 block truncate text-sm">{it.what}</span>
                      <span className="block text-xs text-muted">Last update {fmtDateTime(it.last)}</span>
                    </span>
                    <span className="col-start-2 self-center text-sm font-semibold text-accent sm:col-start-auto">{it.action} →</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {items.length > 14 && <p className="t-small mt-2">{items.length - 14} more. Use the filters in Shipments, Quote requests and Enquiries.</p>}
        </section>

        <section className="card p-5 sm:p-6" aria-labelledby="act-h">
          <div className="flex items-baseline justify-between">
            <h2 id="act-h" className="font-semibold">Recent activity</h2>
            {canAudit && <Link href="/admin/audit" className="link-u text-sm">Audit log</Link>}
          </div>
          {acts.length === 0 ? <p className="t-small mt-4">Nothing recorded yet.</p> : (
            <ol className="mt-3 space-y-3">
              {acts.map((a) => (
                <li key={a.key} className="grid grid-cols-[8px_1fr] gap-3 text-sm">
                  <span className="mt-2 size-1.5 rounded-full bg-[#c9c1b1]" aria-hidden />
                  <span className="min-w-0">
                    {a.href ? <Link href={a.href} className="link-u font-medium">{a.text}</Link> : <span className="font-medium">{a.text}</span>}
                    <span className="block truncate text-xs text-muted">{a.who} · {fmtDateTime(a.at)}</span>
                  </span>
                </li>
              ))}
            </ol>
          )}
          {!canAudit && <p className="t-small mt-3">Staff actions are visible to roles with the audit permission.</p>}
        </section>
      </div>

      <section className="mt-10" aria-labelledby="an-h">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="an-h" className="text-xl font-semibold tracking-[-0.02em]">Analytics</h2>
            <p className="t-small">Shipments and requests booked in the last {days} days, {monthly ? "by month" : "by week"}.</p>
          </div>
          <nav aria-label="Period" className="flex gap-1 rounded-full bg-ink/[0.05] p-1">
            {(Object.keys(RANGES) as Range[]).map((r) => (
              <Link key={r} href={`/admin?range=${r}`} aria-current={r === range ? "true" : undefined} className={`rounded-full px-3 py-1.5 text-sm font-medium ${r === range ? "bg-ink text-white" : "text-ink-2 hover:text-ink"}`}>{r === "365" ? "12 months" : `${r} days`}</Link>
            ))}
          </nav>
        </div>
        <div className="grid gap-6 lg:grid-cols-2">
          {canShip && (
            <Panel title="Shipments booked" note={`${inRange.length} in period`}>
              {inRange.length < 3 ? <TooFew n={inRange.length} need={3} what="shipments" /> : <BarSeries data={shipSeries} label="Shipments booked" />}
            </Panel>
          )}
          {canQuotes && (
            <Panel title="Quote requests received" note={`${quotes.filter((q) => q.createdAt >= since).length} in period`}>
              {quoteSeries.reduce((a, d) => a + d.value, 0) < 3 ? <TooFew n={quoteSeries.reduce((a, d) => a + d.value, 0)} need={3} what="requests" /> : <BarSeries data={quoteSeries} label="Quote requests" tone="accent" />}
            </Panel>
          )}
          {canShip && (
            <Panel title="Where shipments booked in this period stand now">
              {inRange.length === 0 ? <TooFew n={0} need={1} what="shipments" /> : <HBars data={groupData} href={(g) => `/admin/shipments?status=${g}`} />}
            </Panel>
          )}
          {canShip && (
            <Panel title="Delivery performance" note="Delivered shipments with an ETA, delivered on or before it">
              {timed.length < 5 ? <TooFew n={timed.length} need={5} what="delivered shipments with an ETA" /> : (
                <div>
                  <p className="t-num text-4xl font-semibold tracking-[-0.04em]">{Math.round((onTime / timed.length) * 100)}%</p>
                  <p className="t-small mt-1">{onTime} of {timed.length} on time · {timed.length - onTime} late</p>
                  <div className="mt-4 flex h-2 overflow-hidden rounded-full bg-danger/70" aria-hidden><span className="bg-ok" style={{ width: `${(onTime / timed.length) * 100}%` }} /></div>
                </div>
              )}
            </Panel>
          )}
          {canShip && (
            <Panel title="Busiest lanes" note="Origin country → destination country">
              {topLanes.length === 0 ? <TooFew n={0} need={1} what="shipments" /> : <HBars data={topLanes} href={(k) => { const [o, d] = k.split(">"); return `/admin/shipments?oc=${o}&dc=${d}`; }} />}
            </Panel>
          )}
          {updateSeries && (
            <Panel title="Workload: tracking updates posted" note="From the audit log">
              {updateSeries.reduce((a, d) => a + d.value, 0) < 3 ? <TooFew n={updateSeries.reduce((a, d) => a + d.value, 0)} need={3} what="updates" /> : <BarSeries data={updateSeries} label="Tracking updates posted" />}
            </Panel>
          )}
          {can(role, "finance.view") && (
            <Panel title="Accepted quotation value" note="Quotations accepted or booked, requested in this period">
              {revenue.size === 0 ? <p className="t-small">None accepted in this period.</p> : <ul className="space-y-1">{[...revenue].map(([c, v]) => <li key={c} className="t-num text-2xl font-semibold tracking-[-0.03em]">{fmtMoney(v, c)}</li>)}</ul>}
            </Panel>
          )}
        </div>
      </section>
    </>
  );
}

function Kpi({ label, value, href, tone }: { label: string; value: number; href: string; tone?: string }) {
  return (
    <Link href={href} className="block px-4 py-4 transition-colors hover:bg-ink/[0.03]">
      <dt className="text-xs font-medium text-muted">{label}</dt>
      <dd className={`t-num mt-1 text-[1.75rem] font-semibold leading-none tracking-[-0.04em] ${tone ?? ""}`}>{value}</dd>
    </Link>
  );
}

function Panel({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <section className="card p-5 sm:p-6">
      <div className="mb-5 flex items-baseline justify-between gap-3">
        <h3 className="font-semibold">{title}</h3>
        {note && <span className="t-small text-right">{note}</span>}
      </div>
      {children}
    </section>
  );
}

/** Week (Monday) or month buckets covering the last `days` days, oldest first. */
function makeBuckets(days: number, monthly: boolean) {
  const out: { start: string; label: string }[] = [];
  const end = new Date();
  if (monthly) {
    const d = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() - 11, 1));
    for (let i = 0; i < 12; i++) {
      const m = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + i, 1));
      out.push({ start: m.toISOString(), label: m.toLocaleString("en-GB", { month: "short", timeZone: "UTC" }) });
    }
    return out;
  }
  const first = new Date(Date.now() - days * 864e5);
  const monday = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), first.getUTCDate() - ((first.getUTCDay() + 6) % 7)));
  for (let t = monday.getTime(); t <= end.getTime(); t += 7 * 864e5) {
    const w = new Date(t);
    out.push({ start: w.toISOString(), label: w.toLocaleString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }) });
  }
  return out;
}
