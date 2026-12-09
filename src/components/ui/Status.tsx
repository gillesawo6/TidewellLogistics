import { QUOTE_STATUS_LABEL, SHIPMENT_STATUS_LABEL, type QuoteStatus, type ShipmentStatus } from "@/lib/domain";

const SHIP_TONE: Record<ShipmentStatus, string> = {
  created: "chip-neutral", awaiting_pickup: "chip-neutral", picked_up: "chip-progress", processing: "chip-progress",
  in_transit: "chip-progress", customs: "chip-warn", out_for_delivery: "chip-accent", delivered: "chip-ok", exception: "chip-danger",
  on_hold: "chip-warn", cancelled: "chip-neutral",
};
const QUOTE_TONE: Record<QuoteStatus, string> = {
  submitted: "chip-neutral", in_review: "chip-progress", quoted: "chip-accent", accepted: "chip-ok",
  declined: "chip-danger", expired: "chip-neutral", booked: "chip-ok", cancelled: "chip-neutral",
};

export const ShipmentChip = ({ status }: { status: ShipmentStatus }) => <span className={`chip ${SHIP_TONE[status]}`}>{SHIPMENT_STATUS_LABEL[status]}</span>;
export const QuoteChip = ({ status }: { status: QuoteStatus }) => <span className={`chip ${QUOTE_TONE[status]}`}>{QUOTE_STATUS_LABEL[status]}</span>;
