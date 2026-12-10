/**
 * The shipment tracking dossier as a PDF document (A4), drawn with @react-pdf/renderer.
 *
 * It is composed for paper, not copied from the web page: a running header and footer on every page, the
 * identification block with a Code 128 barcode of the real tracking number, status, route, record, packages and
 * the event history. Every value comes from the public tracking record (`PublicTracking`); sections without data
 * are left out rather than filled with placeholders.
 *
 * Fonts are the PDF standard Helvetica and Courier, so text stays selectable and the file small. They cover
 * Western European characters; that is why arrows are drawn as shapes rather than typed.
 */
import { Document, Page, Text, View, Svg, Rect, Path, Line, Polygon, StyleSheet, Font } from "@react-pdf/renderer";
import type { Style } from "@react-pdf/types";

import { code128Modules } from "../../lib/barcode";
import { buildMilestones, nextMilestone, MILESTONE_LABEL } from "../../lib/journey";
import { HANDLING_LABEL, MODE_LABEL, SHIPMENT_STATUS_LABEL, SHIPMENT_TYPE_LABEL, type Handling } from "../../lib/domain";
import type { PublicTracking } from "../../lib/server/shipments";

// Words break only between words: labels like "Awaiting collection" must not be hyphenated.
Font.registerHyphenationCallback((word) => [word]);

const C = { ink: "#0e1726", ink2: "#2b3340", muted: "#5b6472", line: "#e2dcd0", paper: "#f4f1ea", accent: "#b8532a", danger: "#b42318", ok: "#2f7d4f", warn: "#a86a12" };

const s = StyleSheet.create({
  page: { paddingTop: 92, paddingBottom: 70, paddingHorizontal: 42, fontFamily: "Helvetica", fontSize: 9.5, color: C.ink, lineHeight: 1.4 },
  header: { position: "absolute", top: 28, left: 42, right: 42, flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingBottom: 10, borderBottomWidth: 1.2, borderBottomColor: C.ink },
  brand: { flexDirection: "row", alignItems: "center", gap: 8 },
  brandName: { fontFamily: "Helvetica-Bold", fontSize: 11.5, letterSpacing: -0.2 },
  brandLight: { fontFamily: "Helvetica", color: C.muted },
  docTitle: { fontFamily: "Helvetica-Bold", fontSize: 8, letterSpacing: 1.6, color: C.ink, textAlign: "right" },
  docSub: { fontFamily: "Courier", fontSize: 8.5, color: C.muted, textAlign: "right", marginTop: 2 },
  eyebrow: { fontFamily: "Helvetica-Bold", fontSize: 7.5, letterSpacing: 1.4, color: C.muted, marginBottom: 7 },
  section: { marginTop: 20 },
  rule: { borderTopWidth: 0.6, borderTopColor: C.line, marginTop: 20 },
  label: { fontSize: 7.5, color: C.muted, marginBottom: 1.5 },
  value: { fontSize: 9.5, fontFamily: "Helvetica-Bold", color: C.ink },
  mono: { fontFamily: "Courier-Bold" },
  grid: { flexDirection: "row", flexWrap: "wrap", rowGap: 10 },
  cell3: { width: "33.33%", paddingRight: 10 },
  cell2: { width: "50%", paddingRight: 12 },
  th: { fontSize: 7.5, color: C.muted, fontFamily: "Helvetica-Bold", letterSpacing: 0.5 },
  tr: { flexDirection: "row", borderTopWidth: 0.6, borderTopColor: C.line, paddingVertical: 6 },
});

const date = (iso: string | null | undefined) => (iso ? new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(iso)) : null);
const time = (iso: string) => new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" }).format(new Date(iso));
const stamp = (iso: string) => `${date(iso)}, ${time(iso)} UTC`;
const n = (v: number) => v.toLocaleString("en-GB", { maximumFractionDigits: 3 });

/** The Tidewell mark: ink tile, sun over two waterlines. */
function Mark({ size = 20 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64">
      <Rect width="64" height="64" rx="16" fill={C.ink} />
      <Path d="M14 40h36" stroke={C.paper} strokeWidth={4} strokeLinecap="round" />
      <Path d="M20 47h24" stroke={C.paper} strokeOpacity={0.5} strokeWidth={4} strokeLinecap="round" />
      <Path d="M21 34a11 11 0 0 1 22 0z" fill={C.accent} />
    </Svg>
  );
}

/** Code 128 of the tracking number as vector bars, with the required quiet zone. */
function Barcode({ value, width = 210, height = 44 }: { value: string; width?: number; height?: number }) {
  const widths = code128Modules(value);
  const modules = widths.reduce((a, b) => a + b, 0) + 20;
  const m = width / modules;
  let x = 10 * m;
  const bars: { x: number; w: number }[] = [];
  widths.forEach((w, i) => {
    if (i % 2 === 0) bars.push({ x, w: w * m });
    x += w * m;
  });
  return (
    <View>
      <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
        <Rect x={0} y={0} width={width} height={height} fill="#ffffff" />
        {bars.map((b, i) => <Rect key={i} x={b.x} y={0} width={b.w} height={height} fill="#000000" />)}
      </Svg>
      <Text style={{ fontFamily: "Courier", fontSize: 8.5, letterSpacing: 2.2, textAlign: "center", marginTop: 3 }}>{value}</Text>
    </View>
  );
}

function Field({ label, value, mono, style }: { label: string; value: string; mono?: boolean; style?: Style }) {
  return (
    <View style={style} wrap={false}>
      <Text style={s.label}>{label}</Text>
      <Text style={mono ? [s.value, s.mono] : s.value}>{value}</Text>
    </View>
  );
}

export function DossierDocument({ t, generatedAt, company, siteUrl }: { t: PublicTracking; generatedAt: string; company: string; siteUrl: string }) {
  const international = t.origin.countryCode !== t.destination.countryCode;
  const milestones = buildMilestones(t.status, t.events, international);
  const next = nextMilestone(milestones);
  const chrono = [...t.events].sort((a, b) => a.at.localeCompare(b.at));
  const latest = chrono[chrono.length - 1] ?? null;
  const flagged = t.status === "exception" || t.status === "on_hold" || t.status === "cancelled";
  const statusColor = flagged ? C.danger : t.status === "delivered" ? C.ok : C.accent;

  const c = t.cargo;
  const dims = c.lengthCm && c.widthCm && c.heightCm ? { l: c.lengthCm, w: c.widthCm, h: c.heightCm } : null;
  const volume = dims && c.quantity ? (dims.l * dims.w * dims.h * c.quantity) / 1e6 : null;
  const hasPackages = !!(c.quantity || c.weightKg || dims);
  const customs = t.events.filter((e) => e.status === "customs").sort((a, b) => b.at.localeCompare(a.at))[0] ?? null;
  const transport = ([["Carrier", t.transport.carrier], ["Vessel, flight or vehicle", t.transport.voyage], ["Container", t.transport.container], ["Waybill / bill of lading", t.transport.waybill]] as const).filter(([, v]) => !!v) as [string, string][];

  const info: [string, string][] = [
    ["Service", MODE_LABEL[t.mode]],
    ["Shipment type", SHIPMENT_TYPE_LABEL[t.shipmentType] ?? ""],
    ["Booked", date(t.createdAt) ?? ""],
    ...(t.sender ? [["Sender", t.sender] as [string, string]] : []),
    ...(t.recipient ? [["Recipient", t.recipient] as [string, string]] : []),
    ...transport,
  ].filter(([, v]) => v) as [string, string][];

  const [first, ...rest] = company.split(" ");
  const verify = `${siteUrl.replace(/^https?:\/\//, "")}/track?n=${t.trackingNumber}`;

  return (
    <Document title={`Tracking dossier ${t.trackingNumber}`} author={company} subject={`Shipment ${t.reference}`} creator={company} producer={company} language="en-GB">
      <Page size="A4" style={s.page}>
        {/* Running header */}
        <View style={s.header} fixed>
          <View style={s.brand}>
            <Mark />
            <Text style={s.brandName}>{first}<Text style={s.brandLight}>{rest.length ? ` ${rest.join(" ")}` : ""}</Text></Text>
          </View>
          <View>
            <Text style={s.docTitle}>SHIPMENT TRACKING DOSSIER</Text>
            <Text style={s.docSub}>{t.trackingNumber}</Text>
          </View>
        </View>

        {/* Running footer: separate fixed texts (a fixed row container is not laid out reliably at the page foot). */}
        <View style={{ position: "absolute", bottom: 50, left: 42, right: 42, borderTopWidth: 0.6, borderTopColor: C.line }} fixed />
        <Text style={{ position: "absolute", bottom: 36, left: 42, right: 120, fontSize: 7.5, color: C.muted }} fixed>
          {company} · Tracking dossier {t.trackingNumber} · Generated {stamp(generatedAt)}
        </Text>
        <Text style={{ position: "absolute", bottom: 25, left: 42, right: 120, fontSize: 7.5, color: C.muted }} fixed>
          Reflects the tracking record at the time of generation. Current status: {verify}
        </Text>
        <Text style={{ position: "absolute", top: 796, left: 400, right: 42, textAlign: "right", fontSize: 7.5, color: C.ink, fontFamily: "Helvetica-Bold" }} fixed render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />

        {/* Identification */}
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", paddingBottom: 16, borderBottomWidth: 0.6, borderBottomColor: C.line }} wrap={false}>
          <View>
            <Text style={s.label}>Tracking / waybill number</Text>
            <Text style={{ fontFamily: "Courier-Bold", fontSize: 21, letterSpacing: 0.5, marginTop: 2, lineHeight: 1.15 }}>{t.trackingNumber}</Text>
            <View style={{ flexDirection: "row", gap: 18, marginTop: 12 }}>
              <Field label="Reference" value={t.reference} mono />
              <Field label="Booked" value={date(t.createdAt) ?? ""} />
              <Field label="Service" value={MODE_LABEL[t.mode]} />
            </View>
          </View>
          <Barcode value={t.trackingNumber} />
        </View>

        {/* Operational status */}
        <View style={s.section} wrap={false}>
          <Text style={s.eyebrow}>OPERATIONAL STATUS</Text>
          <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between" }}>
            <View style={{ width: "46%" }}>
              <Text style={{ fontFamily: "Helvetica-Bold", fontSize: 17, color: statusColor, letterSpacing: -0.3, lineHeight: 1.2 }}>{SHIPMENT_STATUS_LABEL[t.status]}</Text>
              {t.exceptionNote && <Text style={{ marginTop: 4, color: C.danger }}>{t.exceptionNote}</Text>}
              {next && t.status !== "cancelled" && <Text style={{ marginTop: 4, color: C.muted }}>Next expected step: {next.label}</Text>}
            </View>
            <View style={{ width: "54%", flexDirection: "row", gap: 14, justifyContent: "flex-end" }}>
              <Field label={t.deliveredAt ? "Delivered" : "Estimated delivery"} value={t.deliveredAt ? stamp(t.deliveredAt) : date(t.estimatedDelivery) ?? "Not confirmed yet"} />
              {latest && <Field label="Last update" value={stamp(latest.at)} />}
            </View>
          </View>
          {/* Milestones: done (filled), current (accent ring), upcoming (outline), flag (red). */}
          <View style={{ flexDirection: "row", marginTop: 14 }}>
            {milestones.map((m, i) => {
              const fill = m.state === "done" ? C.ink : m.state === "current" ? C.accent : m.state === "flag" ? C.danger : "#ffffff";
              const stroke = m.state === "upcoming" ? C.line : fill;
              return (
                <View key={m.status} style={{ flex: 1 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", height: 12 }}>
                    <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: fill, borderWidth: 1.2, borderColor: stroke }} />
                    {i < milestones.length - 1 && <View style={{ flex: 1, height: 1, backgroundColor: m.state === "done" ? C.ink : C.line, marginHorizontal: 3 }} />}
                  </View>
                  <Text style={{ fontSize: 7.5, marginTop: 4, paddingRight: 4, color: m.state === "upcoming" ? C.muted : m.state === "flag" ? C.danger : C.ink, fontFamily: m.state === "upcoming" ? "Helvetica" : "Helvetica-Bold" }}>{m.label}</Text>
                  {m.at && <Text style={{ fontSize: 7, color: C.muted }}>{date(m.at)}</Text>}
                </View>
              );
            })}
          </View>
        </View>

        {/* Origin and destination */}
        <View style={[s.section, { flexDirection: "row", alignItems: "center", backgroundColor: C.paper, paddingVertical: 14, paddingHorizontal: 16 }]} wrap={false}>
          <View style={{ width: "42%" }}>
            <Text style={s.eyebrow}>ORIGIN</Text>
            <Text style={{ fontFamily: "Helvetica-Bold", fontSize: 14, lineHeight: 1.2 }}>{t.origin.city}</Text>
            <Text style={{ color: C.ink2, marginTop: 2 }}>{t.origin.countryName}</Text>
          </View>
          <View style={{ width: "16%", alignItems: "center" }}>
            <Svg width={56} height={10}>
              <Line x1={0} y1={5} x2={50} y2={5} stroke={C.accent} strokeWidth={1.2} />
              <Polygon points="56,5 49,1.5 49,8.5" fill={C.accent} />
            </Svg>
            <Text style={{ fontSize: 7, color: C.muted, marginTop: 3 }}>{MODE_LABEL[t.mode]}</Text>
          </View>
          <View style={{ width: "42%", alignItems: "flex-end" }}>
            <Text style={s.eyebrow}>DESTINATION</Text>
            <Text style={{ fontFamily: "Helvetica-Bold", fontSize: 14, textAlign: "right", lineHeight: 1.2 }}>{t.destination.city}</Text>
            <Text style={{ color: C.ink2, textAlign: "right", marginTop: 2 }}>{t.destination.countryName}</Text>
          </View>
        </View>
        {t.lastLocation && t.status !== "delivered" && (
          <Text style={{ marginTop: 6, fontSize: 8, color: C.muted }}>Last recorded location: {t.lastLocation.label}{latest ? ` (${stamp(latest.at)})` : ""}. Positions come from tracking updates, not live GPS.</Text>
        )}

        {/* Shipment information */}
        <View style={s.section} wrap={false}>
          <Text style={s.eyebrow}>SHIPMENT INFORMATION</Text>
          <View style={s.grid}>
            {info.map(([k, v]) => <Field key={k} label={k} value={v} style={s.cell3} mono={k !== "Service" && k !== "Shipment type" && k !== "Booked" && k !== "Sender" && k !== "Recipient"} />)}
          </View>
          {(t.sender || t.recipient) && <Text style={{ marginTop: 8, fontSize: 7.5, color: C.muted }}>Names are shortened and addresses and contact details are omitted, as on the public tracking page.</Text>}
        </View>

        {/* Packages */}
        {hasPackages && (
          <View style={s.section} wrap={false}>
            <Text style={s.eyebrow}>PACKAGES</Text>
            <View style={{ flexDirection: "row", paddingBottom: 5 }}>
              <Text style={[s.th, { width: "40%" }]}>TYPE</Text>
              <Text style={[s.th, { width: "15%", textAlign: "right" }]}>PACKAGES</Text>
              <Text style={[s.th, { width: "25%", textAlign: "right" }]}>SIZE EACH (CM)</Text>
              <Text style={[s.th, { width: "20%", textAlign: "right" }]}>WEIGHT</Text>
            </View>
            <View style={s.tr}>
              <Text style={{ width: "40%" }}>{SHIPMENT_TYPE_LABEL[t.shipmentType] ?? ""}</Text>
              <Text style={{ width: "15%", textAlign: "right" }}>{c.quantity ?? "—"}</Text>
              <Text style={{ width: "25%", textAlign: "right" }}>{dims ? `${dims.l} x ${dims.w} x ${dims.h}` : "Not declared"}</Text>
              <Text style={{ width: "20%", textAlign: "right" }}>{c.weightKg ? `${n(c.weightKg)} kg total` : "—"}</Text>
            </View>
            <View style={{ flexDirection: "row", backgroundColor: C.paper, paddingVertical: 7, paddingHorizontal: 8, marginTop: 4 }}>
              <Field label="Total packages" value={c.quantity ? String(c.quantity) : "—"} style={{ width: "33%" }} />
              <Field label="Gross weight" value={c.weightKg ? `${n(c.weightKg)} kg` : "—"} style={{ width: "33%" }} />
              <Field label="Total volume" value={volume != null ? `${n(volume)} m³` : "Not declared"} style={{ width: "34%" }} />
            </View>
            <Text style={{ marginTop: 5, fontSize: 7.5, color: C.muted }}>As declared at booking: weight is for the whole consignment, size is per package.</Text>
          </View>
        )}

        {/* Handling and customs: only when there is something recorded */}
        {(t.handling.length > 0 || customs) && (
          <View style={s.section} wrap={false}>
            <Text style={s.eyebrow}>HANDLING AND CUSTOMS</Text>
            {t.handling.length > 0 && <Text><Text style={{ fontFamily: "Helvetica-Bold" }}>Handling: </Text>{t.handling.map((h) => HANDLING_LABEL[h as Handling]).join(" · ")}</Text>}
            {customs && <Text style={{ marginTop: 3 }}><Text style={{ fontFamily: "Helvetica-Bold" }}>Customs: </Text>{customs.title} · {stamp(customs.at)}{customs.location ? ` · ${customs.location}` : ""}</Text>}
          </View>
        )}

        {/* Shipment history. The heading needs room after it (never alone at a page foot); the column header is
            fixed inside the table, so it repeats at the top of every page the table continues on. */}
        <View style={s.section} minPresenceAhead={90}>
          <Text style={s.eyebrow}>SHIPMENT HISTORY</Text>
          {chrono.length === 0 && <Text style={{ color: C.muted }}>No tracking events have been recorded yet.</Text>}
        </View>
        {chrono.length > 0 && (
          <View>
            <View style={{ flexDirection: "row", paddingBottom: 5, paddingTop: 2, backgroundColor: "#ffffff" }} fixed>
              <Text style={[s.th, { width: "15%" }]}>DATE</Text>
              <Text style={[s.th, { width: "10%" }]}>TIME (UTC)</Text>
              <Text style={[s.th, { width: "43%" }]}>EVENT</Text>
              <Text style={[s.th, { width: "32%" }]}>LOCATION</Text>
            </View>
            {chrono.map((e) => <HistoryRow key={e.id} e={e} current={e.id === latest?.id} />)}
          </View>
        )}
      </Page>
    </Document>
  );
}

function HistoryRow({ e, current }: { e: PublicTracking["events"][number]; current: boolean }) {
  return (
    <View style={[s.tr, current ? { backgroundColor: C.paper } : {}]} wrap={false}>
      <Text style={{ width: "15%", paddingLeft: current ? 4 : 0 }}>{date(e.at)}</Text>
      <Text style={{ width: "10%", fontFamily: "Courier" }}>{time(e.at)}</Text>
      <View style={{ width: "43%", paddingRight: 8 }}>
        <Text style={{ fontFamily: "Helvetica-Bold" }}>
          {e.title}
          {current ? <Text style={{ color: C.accent }}>  · LATEST</Text> : null}
        </Text>
        {e.description ? <Text style={{ color: C.ink2, marginTop: 1 }}>{e.description}</Text> : null}
        <Text style={{ color: C.muted, fontSize: 7.5, marginTop: 1 }}>{MILESTONE_LABEL[e.status]}</Text>
      </View>
      <Text style={{ width: "32%", color: e.location ? C.ink : C.muted }}>{e.location ?? "Not recorded"}</Text>
    </View>
  );
}

/** Tidewell-Tracking-Dossier-TW12345678903-2026-12-10.pdf */
export const dossierFilename = (tn: string, at: Date) => `Tidewell-Tracking-Dossier-${tn.replace(/[^A-Za-z0-9-]/g, "")}-${at.toISOString().slice(0, 10)}.pdf`;
