/** Shared domain vocabulary. Safe to import from client and server. */
import type { Role } from "./rbac";

export const SHIPMENT_STATUSES = [
  "created",
  "awaiting_pickup",
  "picked_up",
  "processing",
  "in_transit",
  "customs",
  "out_for_delivery",
  "delivered",
  "exception",
  "on_hold",
  "cancelled",
] as const;
export type ShipmentStatus = (typeof SHIPMENT_STATUSES)[number];

export const SHIPMENT_STATUS_LABEL: Record<ShipmentStatus, string> = {
  created: "Shipment created",
  awaiting_pickup: "Awaiting pickup",
  picked_up: "Picked up",
  processing: "Processing",
  in_transit: "In transit",
  customs: "Customs clearance",
  out_for_delivery: "Out for delivery",
  delivered: "Delivered",
  exception: "Exception / delayed",
  on_hold: "On hold",
  cancelled: "Cancelled",
};

/** The forward path a shipment normally takes, for the progress rail. Exception sits outside it. */
export const SHIPMENT_PATH: ShipmentStatus[] = [
  "created", "awaiting_pickup", "picked_up", "processing", "in_transit", "customs", "out_for_delivery", "delivered",
];

/**
 * Which status may follow which. Staff can also repeat the current status (another scan in transit, a second
 * customs note), except on a cancelled shipment, which is closed. Exception and on hold can be raised from any
 * open stage and lead back into the flow; a delivered shipment can only gain an exception (damage, a claim).
 */
export const SHIPMENT_TRANSITIONS: Record<ShipmentStatus, readonly ShipmentStatus[]> = {
  created: ["awaiting_pickup", "picked_up", "processing", "on_hold", "exception", "cancelled"],
  awaiting_pickup: ["picked_up", "processing", "on_hold", "exception", "cancelled"],
  picked_up: ["processing", "in_transit", "on_hold", "exception", "cancelled"],
  processing: ["in_transit", "customs", "out_for_delivery", "on_hold", "exception", "cancelled"],
  in_transit: ["processing", "customs", "out_for_delivery", "delivered", "on_hold", "exception"],
  customs: ["processing", "in_transit", "out_for_delivery", "on_hold", "exception"],
  out_for_delivery: ["in_transit", "delivered", "exception", "on_hold"],
  delivered: ["exception"],
  exception: ["awaiting_pickup", "picked_up", "processing", "in_transit", "customs", "out_for_delivery", "delivered", "on_hold", "cancelled"],
  on_hold: ["awaiting_pickup", "picked_up", "processing", "in_transit", "customs", "out_for_delivery", "exception", "cancelled"],
  cancelled: [],
};

/** The statuses staff may post next: the allowed transitions, plus the current one unless the shipment is closed. */
export function nextStatuses(current: ShipmentStatus): ShipmentStatus[] {
  const next = SHIPMENT_TRANSITIONS[current];
  return current === "cancelled" ? [] : [current, ...next.filter((s) => s !== current)];
}
export const canMoveTo = (from: ShipmentStatus, to: ShipmentStatus) => nextStatuses(from).includes(to);

/** Operational groups used by the dashboard, filters and map. */
export const STATUS_GROUPS = {
  awaiting_dispatch: ["created", "awaiting_pickup", "picked_up", "processing"],
  in_transit: ["in_transit", "customs", "out_for_delivery"],
  delivered: ["delivered"],
  delayed: ["exception"],
  on_hold: ["on_hold"],
  cancelled: ["cancelled"],
} as const satisfies Record<string, readonly ShipmentStatus[]>;
export type StatusGroup = keyof typeof STATUS_GROUPS;
export const STATUS_GROUP_LABEL: Record<StatusGroup, string> = {
  awaiting_dispatch: "Awaiting dispatch",
  in_transit: "In transit",
  delivered: "Delivered",
  delayed: "Delayed / exception",
  on_hold: "On hold",
  cancelled: "Cancelled",
};
export const statusGroup = (s: ShipmentStatus): StatusGroup =>
  (Object.keys(STATUS_GROUPS) as StatusGroup[]).find((g) => (STATUS_GROUPS[g] as readonly ShipmentStatus[]).includes(s))!;
/** Open = still needs work: not delivered and not cancelled. */
export const isOpenStatus = (s: ShipmentStatus) => s !== "delivered" && s !== "cancelled";
/** An open shipment with no tracking update for this long is flagged for attention. */
export const STALE_AFTER_HOURS = 72;

/** Contact-page enquiries: new → in progress → handled. */
export const MESSAGE_STATUS_LABEL: Record<string, string> = { new: "New", in_progress: "In progress", handled: "Handled" };

export const QUOTE_STATUSES = [
  "submitted", "in_review", "quoted", "accepted", "declined", "expired", "booked", "cancelled",
] as const;
export type QuoteStatus = (typeof QUOTE_STATUSES)[number];
export const QUOTE_STATUS_LABEL: Record<QuoteStatus, string> = {
  submitted: "Submitted",
  in_review: "In review",
  quoted: "Quotation sent",
  accepted: "Accepted",
  declined: "Declined",
  expired: "Expired",
  booked: "Booked",
  cancelled: "Cancelled",
};

export const MODES = ["air", "sea", "road", "express"] as const;
export type Mode = (typeof MODES)[number];
export const MODE_LABEL: Record<Mode, string> = {
  air: "Air freight",
  sea: "Sea freight",
  road: "Road freight",
  express: "Express courier",
};

export const SHIPMENT_TYPES = [
  "parcel", "pallet", "fcl", "lcl", "bulk", "vehicle", "documents", "other",
] as const;
export type ShipmentType = (typeof SHIPMENT_TYPES)[number];
export const SHIPMENT_TYPE_LABEL: Record<ShipmentType, string> = {
  parcel: "Parcels / boxes",
  pallet: "Palletised goods",
  fcl: "Full container (FCL)",
  lcl: "Shared container (LCL)",
  bulk: "Bulk / break-bulk",
  vehicle: "Vehicles / machinery",
  documents: "Documents",
  other: "Other",
};

export type Place = {
  countryCode: string;
  countryName: string;
  city: string;
  /** Free-text street address entered by the customer. */
  address?: string;
  lat?: number | null;
  lng?: number | null;
  /** true when the customer typed a place the dataset could not resolve. */
  manual?: boolean;
};

export type Cargo = {
  description: string;
  quantity: number;
  weightKg: number;
  lengthCm?: number | null;
  widthCm?: number | null;
  heightCm?: number | null;
};

export type StoredFile = { path: string; name: string; size: number; contentType: string; uploadedAt: string; uploadedBy?: string };

export type QuoteLine = { label: string; amount: number };
export type Quotation = {
  currency: string;
  lines: QuoteLine[];
  total: number;
  validUntil: string; // ISO date
  notes?: string;
  transitNote?: string;
  sentAt?: string;
  sentBy?: string;
};

export type Quote = {
  id: string;
  reference: string;
  customerUid: string | null;
  accessToken: string; // lets a guest open their quote by link
  contact: { name: string; email: string; phone: string; company?: string };
  shipmentType: ShipmentType;
  mode: Mode;
  origin: Place;
  destination: Place;
  pickupAddress: string;
  deliveryAddress: string;
  cargo: Cargo;
  instructions?: string;
  documents: StoredFile[];
  status: QuoteStatus;
  quotation?: Quotation;
  decisionAt?: string;
  decisionReason?: string;
  shipmentId?: string;
  createdAt: string;
  updatedAt: string;
};

export type ShipmentEvent = {
  id: string;
  status: ShipmentStatus;
  title: string;
  description?: string;
  location?: string;
  at: string; // ISO, when it happened
  /** Coordinates of `location` when it resolved to a known city; never guessed. */
  lat?: number | null;
  lng?: number | null;
  createdAt: string;
  createdBy?: string;
  /** Set when staff corrected the text of the event after posting it. */
  editedAt?: string | null;
  editedBy?: string | null;
};

/** Handling instructions staff can set on a shipment. These are shown on public tracking. */
export const HANDLING = ["fragile", "temperature_controlled", "keep_dry", "this_way_up", "dangerous_goods", "heavy_lift", "do_not_stack"] as const;
export type Handling = (typeof HANDLING)[number];
export const HANDLING_LABEL: Record<Handling, string> = {
  fragile: "Fragile",
  temperature_controlled: "Temperature controlled",
  keep_dry: "Keep dry",
  this_way_up: "This way up",
  dangerous_goods: "Dangerous goods (declared)",
  heavy_lift: "Heavy lift",
  do_not_stack: "Do not stack",
};

/** Carrier and transport references staff can add. Shown on public tracking when set. */
export type TransportRefs = { carrier?: string; voyage?: string; container?: string; waybill?: string };

/** The person receiving the goods, when known. Internal to staff; never shown on public tracking. */
export type Recipient = { name: string; phone?: string; email?: string };

export type Shipment = {
  id: string;
  reference: string;
  trackingNumber: string;
  customerUid: string | null;
  customerEmail: string;
  customerName: string;
  customerPhone?: string | null;
  recipient?: Recipient | null;
  quoteId?: string | null;
  mode: Mode;
  shipmentType: ShipmentType;
  origin: Place;
  destination: Place;
  pickupAddress?: string;
  deliveryAddress?: string;
  cargo: Cargo;
  status: ShipmentStatus;
  estimatedDelivery?: string | null; // ISO date set by staff
  deliveredAt?: string | null;
  exceptionNote?: string | null;
  documents: StoredFile[];
  /** Public handling instructions, when set by staff. */
  handling?: Handling[] | null;
  /** Public carrier and transport references, when set by staff. */
  transport?: TransportRefs | null;
  /** When the latest tracking event happened; drives the "no recent update" check. */
  lastEventAt?: string | null;
  /** Where the latest located event happened, when it resolved to coordinates. */
  lastLocation?: { label: string; lat: number; lng: number } | null;
  createdBy?: string | null;
  createdAt: string;
  updatedAt: string;
};

export type UserProfile = {
  uid: string;
  email: string;
  name: string;
  phone?: string;
  company?: string;
  role: Role;
  status: "active" | "suspended";
  emailVerified?: boolean;
  notify: { quoteUpdates: boolean; shipmentUpdates: boolean; marketing: boolean };
  createdAt: string;
  lastLoginAt?: string;
};

export type RateCard = {
  mode: Mode;
  active: boolean;
  currency: string;
  baseFee: number;
  perKg: number;
  minCharge: number;
  fuelSurchargePct: number;
  /** Volumetric divisor in cm³/kg (e.g. 6000 air, 5000 express, 1000 sea per CBM-ton rule). */
  volumetricDivisor: number;
  handlingFee: number;
  notes?: string;
  updatedAt?: string;
  updatedBy?: string;
};

export type Service = {
  slug: string;
  title: string;
  summary: string;
  body: string;
  benefits: string[];
  process: string[];
  image: string;
  imageAlt: string;
  mode?: Mode | null;
  order: number;
  published: boolean;
  updatedAt?: string;
};

export type Office = { name: string; street: string; city: string; country: string; lat?: number | null; lng?: number | null };

export type SiteSettings = {
  companyName: string;
  tagline: string;
  intro: string;
  mission: string;
  vision: string;
  values: { title: string; body: string }[];
  emails: { label: string; address: string }[];
  phones: { label: string; number: string }[];
  whatsapp: { enabled: boolean; number: string; message: string };
  offices: Office[];
  hours: { days: string; time: string }[];
  social: { label: string; url: string }[];
  announcement: { enabled: boolean; text: string; href?: string };
  /** Figures staff have verified. Shown only when present. */
  stats: { label: string; value: string }[];
  notifyEmails: string[];
  updatedAt?: string;
};

export type Faq = { id: string; question: string; answer: string; order: number };
export type Testimonial = { id: string; quote: string; name: string; company?: string; published: boolean };
export type LegalPage = { slug: string; title: string; body: string; updatedAt?: string };

export type EmailStatus = "queued" | "sending" | "sent" | "delivered" | "bounced" | "failed" | "captured";
export type EmailRecord = {
  id: string;
  idempotencyKey: string;
  template: string;
  to: string;
  subject: string;
  html: string;
  text: string;
  status: EmailStatus;
  attempts: number;
  lastError?: string | null;
  provider?: string;
  providerId?: string | null;
  nextAttemptAt?: string | null;
  createdAt: string;
  sentAt?: string | null;
  related?: { kind: string; id: string } | null;
};
