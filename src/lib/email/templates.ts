import "server-only";
import type { SiteSettings } from "@/lib/domain";

/** Branded, table-based email layout that renders in Gmail, Outlook and Apple Mail. */

const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const INK = "#0E1726";
const MUTED = "#5B6472";
const ACCENT = "#B8532A";
const GROUND = "#F4F1EA";

export type Rendered = { subject: string; html: string; text: string };
type Row = [string, string];

function layout(s: SiteSettings, opts: { preheader: string; heading: string; intro: string; rows?: Row[]; cta?: { label: string; href: string }; outro?: string; reference?: string }): string {
  const rows = (opts.rows ?? [])
    .map(
      ([k, v]) =>
        `<tr><td style="padding:10px 0;border-top:1px solid #E7E2D8;color:${MUTED};font-size:14px;width:42%">${esc(k)}</td><td style="padding:10px 0;border-top:1px solid #E7E2D8;color:${INK};font-size:14px;font-weight:600">${esc(v)}</td></tr>`,
    )
    .join("");
  const contact = [s.emails[0]?.address, s.phones[0]?.number].filter(Boolean).map(esc).join(" · ");
  const office = s.offices[0] ? `${esc(s.offices[0].street)}, ${esc(s.offices[0].city)}, ${esc(s.offices[0].country)}` : "";
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(opts.heading)}</title></head>
<body style="margin:0;padding:0;background:${GROUND};font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;color:${INK}">
<span style="display:none!important;opacity:0;color:transparent;height:0;width:0;overflow:hidden">${esc(opts.preheader)}</span>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:${GROUND}"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px">
<tr><td style="padding:0 4px 20px"><table role="presentation" cellspacing="0" cellpadding="0"><tr>
<td style="width:28px;height:28px;background:${INK};border-radius:8px;text-align:center;vertical-align:middle"><span style="display:inline-block;width:10px;height:10px;border-radius:5px;background:${ACCENT}"></span></td>
<td style="padding-left:10px;font-size:16px;font-weight:700;letter-spacing:-0.01em;color:${INK}">${esc(s.companyName)}</td></tr></table></td></tr>
<tr><td style="background:#FFFFFF;border-radius:18px;padding:36px 32px;border:1px solid #E7E2D8">
${opts.reference ? `<p style="margin:0 0 12px;font-size:12px;letter-spacing:0.08em;text-transform:uppercase;color:${MUTED}">Reference <span style="color:${INK};font-family:ui-monospace,Menlo,Consolas,monospace;letter-spacing:0">${esc(opts.reference)}</span></p>` : ""}
<h1 style="margin:0 0 14px;font-size:24px;line-height:1.2;letter-spacing:-0.02em;color:${INK}">${esc(opts.heading)}</h1>
<p style="margin:0 0 22px;font-size:15px;line-height:1.6;color:#2B3340">${esc(opts.intro)}</p>
${rows ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 0 24px">${rows}</table>` : ""}
${opts.cta ? `<table role="presentation" cellspacing="0" cellpadding="0" style="margin:4px 0 8px"><tr><td style="background:${INK};border-radius:999px"><a href="${esc(opts.cta.href)}" style="display:inline-block;padding:13px 24px;color:#FFFFFF;text-decoration:none;font-size:15px;font-weight:600">${esc(opts.cta.label)}</a></td></tr></table>` : ""}
${opts.outro ? `<p style="margin:20px 0 0;font-size:14px;line-height:1.6;color:${MUTED}">${esc(opts.outro)}</p>` : ""}
</td></tr>
<tr><td style="padding:22px 6px 0;font-size:12px;line-height:1.6;color:${MUTED}">
${esc(s.companyName)}${office ? ` · ${office}` : ""}<br>${contact}<br>
You received this email because of activity on your ${esc(s.companyName)} account or a request you made on our website.
</td></tr></table></td></tr></table></body></html>`;
}

function text(opts: { heading: string; intro: string; rows?: Row[]; cta?: { label: string; href: string }; outro?: string; reference?: string }, s: SiteSettings) {
  return [
    s.companyName,
    "",
    opts.reference ? `Reference: ${opts.reference}` : "",
    opts.heading,
    "",
    opts.intro,
    "",
    ...(opts.rows ?? []).map(([k, v]) => `${k}: ${v}`),
    "",
    opts.cta ? `${opts.cta.label}: ${opts.cta.href}` : "",
    opts.outro ?? "",
  ]
    .filter((l, i, a) => !(l === "" && a[i - 1] === ""))
    .join("\n");
}

function build(s: SiteSettings, subject: string, o: Parameters<typeof layout>[1]): Rendered {
  return { subject, html: layout(s, o), text: text(o, s) };
}

export type TemplateData = Record<string, unknown> & { siteUrl: string };

/** Every transactional template. Each returns subject, HTML and plain-text parts. */
export const TEMPLATES = {
  password_reset: (s: SiteSettings, d: TemplateData) =>
    build(s, "Reset your password", {
      preheader: "A link to choose a new password.",
      heading: "Reset your password",
      intro: "Someone asked to reset the password for this account. Use the button to choose a new one. The link expires in an hour.",
      cta: { label: "Choose a new password", href: String(d.link) },
      outro: "If this wasn't you, ignore this email; your password stays the same.",
    }),
  quote_received: (s: SiteSettings, d: TemplateData) =>
    build(s, `We received your quote request ${d.reference}`, {
      preheader: "Our team is reviewing your shipment details.",
      reference: String(d.reference),
      heading: "Your quote request is in",
      intro: `Thank you, ${d.name}. Our team is reviewing your shipment and will send a priced quotation to this address.`,
      rows: [["Route", String(d.route)], ["Mode", String(d.mode)], ["Cargo", String(d.cargo)]],
      cta: { label: "View your request", href: String(d.link) },
    }),
  admin_new_quote: (s: SiteSettings, d: TemplateData) =>
    build(s, `New quote request ${d.reference} — ${d.route}`, {
      preheader: `${d.name} asked for a ${d.mode} quotation.`,
      reference: String(d.reference),
      heading: "New quote request",
      intro: `${d.name}${d.company ? ` (${d.company})` : ""} submitted a request.`,
      rows: [["Route", String(d.route)], ["Mode", String(d.mode)], ["Cargo", String(d.cargo)], ["Contact", String(d.contact)]],
      cta: { label: "Review in admin", href: `${d.siteUrl}/admin/quotes/${d.id}` },
    }),
  quotation_sent: (s: SiteSettings, d: TemplateData) =>
    build(s, `Your quotation ${d.reference} is ready`, {
      preheader: `Total ${d.total}, valid until ${d.validUntil}.`,
      reference: String(d.reference),
      heading: "Your quotation is ready",
      intro: "Review the charges and accept or decline the quotation online. Once accepted, we book your shipment and issue a tracking number.",
      rows: [["Route", String(d.route)], ["Total", String(d.total)], ["Valid until", String(d.validUntil)]],
      cta: { label: "Review quotation", href: String(d.link) },
    }),
  quote_accepted: (s: SiteSettings, d: TemplateData) =>
    build(s, `Quotation ${d.reference} accepted`, {
      preheader: "Thank you. We are preparing your booking.",
      reference: String(d.reference),
      heading: "Quotation accepted",
      intro: "Thank you. We are converting your quotation into a booking and will send your shipment reference and tracking number next.",
      rows: [["Route", String(d.route)], ["Total", String(d.total)]],
      cta: { label: "View quotation", href: String(d.link) },
    }),
  quote_declined: (s: SiteSettings, d: TemplateData) =>
    build(s, `Quotation ${d.reference} declined`, {
      preheader: "We've recorded your decision.",
      reference: String(d.reference),
      heading: "Quotation declined",
      intro: "We've recorded that you declined this quotation. Reply to this email or request a new quote if your plans change.",
      cta: { label: "Request a new quote", href: `${d.siteUrl}/quote` },
    }),
  admin_quote_decision: (s: SiteSettings, d: TemplateData) =>
    build(s, `Quotation ${d.reference} ${d.decision}`, {
      preheader: `${d.name} ${d.decision} the quotation.`,
      reference: String(d.reference),
      heading: `Quotation ${d.decision}`,
      intro: `${d.name} ${d.decision} quotation ${d.reference}.${d.reason ? ` Reason given: ${d.reason}` : ""}`,
      cta: { label: "Open in admin", href: `${d.siteUrl}/admin/quotes/${d.id}` },
    }),
  booking_confirmed: (s: SiteSettings, d: TemplateData) =>
    build(s, `Booking confirmed — tracking ${d.trackingNumber}`, {
      preheader: `Shipment ${d.reference} is booked.`,
      reference: String(d.reference),
      heading: "Your shipment is booked",
      intro: "Your booking is confirmed. Use the tracking number below to follow the shipment at any time.",
      rows: [["Tracking number", String(d.trackingNumber)], ["Route", String(d.route)], ["Mode", String(d.mode)]],
      cta: { label: "Track shipment", href: `${d.siteUrl}/track?n=${d.trackingNumber}` },
    }),
  shipment_status: (s: SiteSettings, d: TemplateData) =>
    build(s, `${d.statusLabel}: ${d.trackingNumber}`, {
      preheader: String(d.title),
      reference: String(d.trackingNumber),
      heading: String(d.statusLabel),
      intro: `${d.title}${d.description ? ` — ${d.description}` : ""}`,
      rows: [["Route", String(d.route)], ...(d.location ? [["Location", String(d.location)] as Row] : []), ...(d.eta ? [["Estimated delivery", String(d.eta)] as Row] : [])],
      cta: { label: "Track shipment", href: `${d.siteUrl}/track?n=${d.trackingNumber}` },
    }),
  shipment_dispatched: (s: SiteSettings, d: TemplateData) =>
    build(s, `Your shipment is on its way: ${d.trackingNumber}`, {
      preheader: "Your cargo has left origin.",
      reference: String(d.trackingNumber),
      heading: "Your shipment is on its way",
      intro: `${d.title}${d.description ? ` — ${d.description}` : ""}`,
      rows: [["Route", String(d.route)], ...(d.eta ? [["Estimated delivery", String(d.eta)] as Row] : [])],
      cta: { label: "Track shipment", href: `${d.siteUrl}/track?n=${d.trackingNumber}` },
    }),
  shipment_out_for_delivery: (s: SiteSettings, d: TemplateData) =>
    build(s, `Out for delivery today: ${d.trackingNumber}`, {
      preheader: "Your shipment is with the driver.",
      reference: String(d.trackingNumber),
      heading: "Out for delivery",
      intro: "Your shipment is with the delivery driver. Please make sure someone is available to receive it and sign.",
      rows: [["Deliver to", String(d.destination)]],
      cta: { label: "Track shipment", href: `${d.siteUrl}/track?n=${d.trackingNumber}` },
    }),
  shipment_delivered: (s: SiteSettings, d: TemplateData) =>
    build(s, `Delivered: ${d.trackingNumber}`, {
      preheader: "Your shipment has been delivered.",
      reference: String(d.trackingNumber),
      heading: "Delivered",
      intro: `Your shipment was delivered${d.location ? ` in ${d.location}` : ""}. Thank you for shipping with ${s.companyName}.`,
      cta: { label: "View shipment", href: `${d.siteUrl}/track?n=${d.trackingNumber}` },
    }),
  contact_received: (s: SiteSettings, d: TemplateData) =>
    build(s, "We received your message", {
      preheader: "A member of our team will reply.",
      heading: "We received your message",
      intro: `Thank you, ${d.name}. A member of our team will reply to this address, usually within one working day.`,
      rows: [["Topic", String(d.category)]],
    }),
  admin_contact: (s: SiteSettings, d: TemplateData) =>
    build(s, `Contact form: ${d.category} — ${d.name}`, {
      preheader: String(d.message).slice(0, 90),
      heading: "New contact message",
      intro: String(d.message),
      rows: [["From", `${d.name} <${d.email}>`], ["Phone", String(d.phone || "—")], ["Topic", String(d.category)]],
      cta: { label: "Open messages", href: `${d.siteUrl}/admin/messages` },
    }),
} as const;

export type TemplateName = keyof typeof TEMPLATES;
export const TEMPLATE_NAMES = Object.keys(TEMPLATES) as TemplateName[];
