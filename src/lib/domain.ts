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
};

/** The forward path a shipment normally takes, for the progress rail. Exception sits outside it. */
export const SHIPMENT_PATH: ShipmentStatus[] = [
  "created", "awaiting_pickup", "picked_up", "processing", "in_transit", "customs", "out_for_delivery", "delivered",
];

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
  createdAt: string;
  createdBy?: string;
};

export type Shipment = {
  id: string;
  reference: string;
  trackingNumber: string;
  customerUid: string | null;
  customerEmail: string;
  customerName: string;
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
