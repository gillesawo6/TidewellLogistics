/** Turns audit log entries into plain sentences and links. Safe to import on client and server. */
import { SHIPMENT_STATUS_LABEL, QUOTE_STATUS_LABEL, type ShipmentStatus, type QuoteStatus } from "./domain";

type Details = Record<string, unknown> | null | undefined;
const str = (v: unknown) => (typeof v === "string" ? v : "");

export function describeAudit(action: string, d: Details): string {
  const ref = str(d?.reference) || str(d?.trackingNumber);
  switch (action) {
    case "shipment.create": return `Shipment ${ref || ""} created`.replace("  ", " ");
    case "shipment.event": {
      const to = SHIPMENT_STATUS_LABEL[d?.status as ShipmentStatus] ?? str(d?.status);
      const from = SHIPMENT_STATUS_LABEL[d?.from as ShipmentStatus];
      return from && from !== to ? `${ref ? `${ref}: ` : ""}${from} → ${to}` : `${ref ? `${ref}: ` : ""}tracking update “${str(d?.title)}”`;
    }
    case "shipment.event_edit": return "Tracking update corrected";
    case "shipment.update": return "Shipment contacts or delivery details changed";
    case "shipment.document": return `Document added: ${str(d?.name)}`;
    case "quote.send_quotation": return "Quotation sent to the customer";
    case "quote.accepted": return "Customer accepted the quotation";
    case "quote.declined": return "Customer declined the quotation";
    case "auth.signin": return `Staff sign-in: ${str(d?.email)}`;
    case "auth.denied": return `Sign-in refused: ${str(d?.email)}`;
    case "quote.status": return `Quote moved to ${QUOTE_STATUS_LABEL[d?.status as QuoteStatus] ?? str(d?.status)}`;
    case "quote.accept_on_behalf": return "Quotation acceptance recorded by staff";
    case "message.status": return `Enquiry marked ${str(d?.status).replace("_", " ")}`;
    case "rates.save": return "Rate card saved";
    case "email.retry": return "Email retried";
    default:
      if (action.startsWith("content.")) return "Website content changed";
      if (action.startsWith("staff.") || action.startsWith("access.")) return "Staff access changed";
      return action.replace(/[._]/g, " ");
  }
}

/** Where an audited record lives in the admin, when it has a page. */
export function auditHref(target: { kind?: string; id?: string } | null | undefined): string | null {
  if (!target?.id) return null;
  switch (target.kind) {
    case "shipment": return `/admin/shipments/${target.id}`;
    case "quote": return `/admin/quotes/${target.id}`;
    case "message": return `/admin/messages/${target.id}`;
    case "service": return `/admin/services/${target.id}`;
    case "rateCard": return "/admin/rates";
    default: return null;
  }
}
