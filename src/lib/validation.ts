import { z } from "zod";
import { MODES, SHIPMENT_STATUSES, SHIPMENT_TYPES } from "./domain";

const trimmed = (max: number) => z.string().trim().max(max);
const required = (msg: string, max = 200) => z.string().trim().min(1, msg).max(max);

export const phoneSchema = z
  .string()
  .trim()
  .min(6, "Enter a phone number with country code")
  .max(24)
  .regex(/^\+?[0-9 ()-]{6,24}$/, "Use digits, spaces and an optional leading +");

export const placeSchema = z.object({
  countryCode: z.string().trim().length(2, "Choose a country"),
  countryName: required("Choose a country", 80),
  city: required("Choose or type a city", 120),
  address: trimmed(300).optional(),
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
  manual: z.boolean().optional(),
});

const positive = (label: string, max: number) =>
  z.coerce.number({ message: `${label} must be a number` }).positive(`${label} must be more than 0`).max(max, `${label} looks too large`);
const optionalDim = z.preprocess((v) => (v === "" || v === null || v === undefined ? null : v), z.coerce.number().positive("Must be more than 0").max(5000).nullable());

export const cargoSchema = z.object({
  description: required("Describe the goods", 1000).min(3, "Describe the goods"),
  quantity: z.coerce.number({ message: "Enter a quantity" }).int("Whole numbers only").min(1, "At least 1").max(100000),
  weightKg: positive("Weight", 500000),
  lengthCm: optionalDim,
  widthCm: optionalDim,
  heightCm: optionalDim,
});

export const contactSchema = z.object({
  name: required("Enter your full name", 120).min(2, "Enter your full name"),
  email: z.string().trim().toLowerCase().email("Enter a valid email address").max(200),
  phone: phoneSchema,
  company: trimmed(160).optional(),
});

export const quoteRequestSchema = z.object({
  contact: contactSchema,
  shipmentType: z.enum(SHIPMENT_TYPES, { message: "Choose a shipment type" }),
  mode: z.enum(MODES, { message: "Choose a shipping method" }),
  origin: placeSchema,
  destination: placeSchema,
  pickupAddress: required("Enter the pickup address", 400),
  deliveryAddress: required("Enter the delivery address", 400),
  cargo: cargoSchema,
  instructions: trimmed(2000).optional(),
  website: z.string().max(0).optional(), // honeypot
});
export type QuoteRequestInput = z.infer<typeof quoteRequestSchema>;

export const contactMessageSchema = z.object({
  name: required("Enter your name", 120),
  email: z.string().trim().toLowerCase().email("Enter a valid email address"),
  phone: z.string().trim().max(24).optional(),
  category: z.enum(["quote", "tracking", "customs", "account", "partnership", "other"], { message: "Choose a topic" }),
  message: required("Write a message", 4000).min(10, "Tell us a little more (10 characters or more)"),
  website: z.string().max(0).optional(),
});

export const quotationSchema = z.object({
  currency: z.string().trim().length(3, "Use a 3-letter currency code").toUpperCase(),
  lines: z
    .array(z.object({ label: required("Label each charge", 120), amount: z.coerce.number().min(0, "No negative charges").max(1e10) }))
    .min(1, "Add at least one charge"),
  validUntil: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a validity date"),
  notes: trimmed(2000).optional(),
  transitNote: trimmed(300).optional(),
});

export const shipmentEventSchema = z.object({
  status: z.enum(SHIPMENT_STATUSES),
  title: required("Give the update a title", 160),
  description: trimmed(1000).optional(),
  location: trimmed(160).optional(),
  at: z.string().min(10, "Pick when it happened"),
  notify: z.boolean().default(true),
});

export const eventEditSchema = z.object({
  title: required("Give the update a title", 160),
  description: trimmed(1000).optional(),
  location: trimmed(160).optional(),
  at: z.string().min(10, "Pick when it happened"),
});

export const rateCardSchema = z.object({
  mode: z.enum(MODES),
  active: z.boolean(),
  currency: z.string().trim().length(3).toUpperCase(),
  baseFee: z.coerce.number().min(0),
  perKg: z.coerce.number().min(0),
  minCharge: z.coerce.number().min(0),
  fuelSurchargePct: z.coerce.number().min(0).max(100),
  volumetricDivisor: z.coerce.number().int().min(1).max(100000),
  handlingFee: z.coerce.number().min(0),
  notes: trimmed(500).optional(),
});

/** Flattens zod issues to { "contact.email": "message" } for field-level errors. */
export function fieldErrors(err: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const i of err.issues) {
    const k = i.path.join(".");
    if (!out[k]) out[k] = i.message;
  }
  return out;
}
