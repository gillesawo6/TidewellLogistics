import type { LegalPage, Service, SiteSettings } from "./domain";

/**
 * Starting content used until staff save their own in Admin → Content.
 * Contacts use .example addresses and no phone numbers on purpose: replace them with the real ones.
 * Nothing here claims figures, certifications or partners; add verified ones in the admin.
 */
export const DEFAULT_SETTINGS: SiteSettings = {
  companyName: "Tidewell Logistics",
  tagline: "Freight, customs and delivery between the UK and the world.",
  intro:
    "Tidewell moves cargo by air, sea and road for importers, exporters and families who need it to arrive whole and on time. One team books the space, clears the paperwork and stays on the shipment until it is signed for.",
  mission:
    "Make international shipping into and out of the UK as clear as posting a letter: a price you can read, a date you can plan around and a person who answers.",
  vision:
    "A country where a small manufacturer in the Midlands ships to Rotterdam, Chicago or Shanghai with the same confidence as a multinational.",
  values: [
    { title: "Say the real date", body: "We quote transit times we can hold and tell you the moment one slips, with the reason." },
    { title: "Paperwork done right", body: "Customs entries, invoices and certificates checked before cargo moves, not after it stops." },
    { title: "One owner per shipment", body: "Every booking has a named coordinator from pickup to proof of delivery." },
    { title: "Cargo treated as yours", body: "Handled, stored and loaded as if the invoice were ours to pay." },
  ],
  emails: [
    { label: "General enquiries", address: "hello@tidewell.example" },
    { label: "Quotes and bookings", address: "quotes@tidewell.example" },
  ],
  phones: [],
  whatsapp: { enabled: false, number: "", message: "Hello, I would like to enquire about your logistics services." },
  offices: [{ name: "Head office", street: "Digbeth", city: "Birmingham", country: "United Kingdom", lat: 52.4755, lng: -1.884 }],
  hours: [
    { days: "Monday to Friday", time: "08:00 – 18:00" },
    { days: "Saturday", time: "09:00 – 13:00" },
  ],
  social: [],
  announcement: { enabled: false, text: "" },
  stats: [],
  notifyEmails: [],
};

const P = "/photos/";

export const DEFAULT_SERVICES: Service[] = [
  {
    slug: "air-freight",
    title: "Air freight",
    summary: "Consolidated and direct air cargo for goods that cannot wait for the sea.",
    body:
      "We book space on scheduled freighter and passenger-belly capacity, build the cargo at origin and handle the export and import formalities at both airports. Shipments move as consolidated cargo when timing allows, or direct when a date is fixed.",
    benefits: ["Airport-to-airport or door-to-door", "Dangerous-goods paperwork checked before acceptance", "Chargeable weight shown on the quotation, line by line"],
    process: ["Send dimensions and weight", "We confirm space and a flight window", "Pickup and export clearance", "Flight, arrival and import clearance", "Delivery and proof of delivery"],
    image: P + "air-cargo-loader.jpg",
    imageAlt: "A cargo container being lifted on a loader into the hold of a passenger aircraft",
    mode: "air",
    order: 1,
    published: true,
  },
  {
    slug: "sea-freight",
    title: "Sea freight",
    summary: "Full and shared containers through Felixstowe, Southampton, London Gateway and the other main UK ports.",
    body:
      "Full container loads for volume, shared containers when a full box is too much. We book with carriers, arrange haulage to and from the terminal, and track the vessel until the container is released at destination.",
    benefits: ["FCL and LCL options on one quotation", "Haulage to and from the terminal", "Release and demurrage dates watched for you"],
    process: ["Request a quote with cargo details", "Booking confirmed with the carrier", "Container stuffing and export clearance", "Ocean transit and arrival notice", "Import clearance and delivery"],
    image: P + "sea-vessel-aerial.jpg",
    imageAlt: "A loaded container ship alongside a quay with cranes working the deck",
    mode: "sea",
    order: 2,
    published: true,
  },
  {
    slug: "road-freight",
    title: "Road freight",
    summary: "Full and part loads across the UK and to and from Europe.",
    body:
      "Trucks for full and part loads between ports, distribution centres and cities across the UK, and to and from Europe by ferry and the Channel Tunnel. We plan the route, prepare the customs and transit documents for cross-border legs and report each stage.",
    benefits: ["Full truck and part loads", "Customs and transit documents for EU legs prepared", "Road route shown on the map from real routing data"],
    process: ["Tell us the load and the dates", "Truck and route confirmed", "Loading and departure", "Port, border and checkpoint updates", "Delivery and signed receipt"],
    image: P + "lorry-a14.jpg",
    imageAlt: "Container lorries on the A14 dual carriageway towards Felixstowe",
    mode: "road",
    order: 3,
    published: true,
  },
  {
    slug: "express-delivery",
    title: "Express delivery",
    summary: "Documents and small parcels, door to door, with the fastest available routing.",
    body:
      "For documents, samples and parcels that must arrive on a date. We collect, route on the fastest available service and deliver against a signature.",
    benefits: ["Collection from your door", "Signature on delivery", "Status updates by email at every step"],
    process: ["Book online or request a quote", "Collection", "Fast routing", "Delivery against signature"],
    image: P + "rail-terminal.jpg",
    imageAlt: "A gantry crane over stacked containers at the Freightliner rail terminal in Birmingham",
    mode: "express",
    order: 4,
    published: true,
  },
  {
    slug: "customs-clearance",
    title: "Customs clearance",
    summary: "Import and export declarations prepared, lodged and followed through.",
    body:
      "We prepare and lodge UK import and export declarations with HMRC, check invoices, packing lists, commodity codes and certificates of origin against the goods, and follow the entry until release. Duty and import VAT are passed through at cost with the official statements.",
    benefits: ["Documents checked before arrival", "Duty and import VAT passed through at cost", "Release status sent to you by email"],
    process: ["Send commercial documents", "We check classification and values", "Declaration lodged", "Inspection if selected", "Release and handover"],
    image: P + "terminal-cranes.jpg",
    imageAlt: "Ship-to-shore cranes over a container vessel at a river terminal",
    mode: null,
    order: 5,
    published: true,
  },
  {
    slug: "warehousing",
    title: "Warehousing",
    summary: "Storage, cross-docking and order preparation in the Midlands, at the centre of the UK road network.",
    body:
      "Short- and long-term storage on racking, cross-docking for onward trucks, and pick-and-pack for distributors. Stock is received against your documents and released on your instruction.",
    benefits: ["Racked and floor storage", "Cross-dock for onward delivery", "Receipts and releases recorded per order"],
    process: ["Agree space and handling", "Goods received and counted", "Stored on racking", "Picked and released on instruction"],
    image: P + "warehouse-racks.jpg",
    imageAlt: "A large warehouse with tall pallet racking and a forklift moving stock",
    mode: null,
    order: 6,
    published: true,
  },
  {
    slug: "freight-forwarding",
    title: "Freight forwarding",
    summary: "One contract for the whole move: carriers, handling, customs and delivery.",
    body:
      "We act as your forwarder across modes: choosing carriers, combining air, sea and road where it saves time or cost, and carrying the documentation through every handover.",
    benefits: ["Multimodal planning", "One point of contact", "One invoice for the move"],
    process: ["Brief us on the cargo and dates", "Plan and quotation", "Booking across carriers", "Coordination at each handover", "Delivery and closing documents"],
    image: P + "gantry-cranes.jpg",
    imageAlt: "A row of yellow container gantry cranes along a quay",
    mode: null,
    order: 7,
    published: true,
  },
  {
    slug: "business-logistics",
    title: "Business logistics",
    summary: "Regular lanes, account pricing and reporting for companies that ship every week.",
    body:
      "For companies with recurring volume: agreed lanes, account rate cards, consolidated invoicing and a monthly report of every shipment and its documents.",
    benefits: ["Account rate cards", "A named account coordinator", "Monthly shipment reports"],
    process: ["Review your lanes and volumes", "Agree rate cards and service levels", "Agree who books and who receives updates", "Ship, track and review monthly"],
    image: P + "warehouse-automated.jpg",
    imageAlt: "Stacked cartons on a pallet moving along a roller conveyor in an automated warehouse",
    mode: null,
    order: 8,
    published: true,
  },
];

export const DEFAULT_LEGAL: LegalPage[] = [
  {
    slug: "privacy",
    title: "Privacy policy",
    body:
      "## What we collect\nWe collect the details you give us to quote, book and deliver shipments: your name, email, phone number, company, addresses and cargo details, and any documents you upload.\n\n## Why we use it\nTo prepare quotations, carry out shipments, clear customs, send you updates you have asked for and meet our legal obligations.\n\n## Who we share it with\nCarriers, customs authorities and agents who handle your shipment, only as far as each needs to do their part.\n\n## How long we keep it\nShipment records are kept for as long as tax and customs law requires. Contact details are deleted on request when no legal hold applies.\n\n## Your rights\nUnder the UK GDPR and the Data Protection Act 2018 you can ask to see, correct or delete your data, or object to how we use it, by writing to the address on our contact page. If you are unhappy with our answer you can complain to the Information Commissioner's Office (ico.org.uk).\n\n*This text is a starting draft. Have it reviewed against UK data protection law before publishing.*",
  },
  {
    slug: "terms",
    title: "Terms and conditions",
    body:
      "## Quotations\nQuotations are valid until the date shown on them and are based on the cargo details provided. Different weights, dimensions or cargo may change the price.\n\n## Bookings\nA booking is confirmed when a quotation is accepted and a shipment reference is issued.\n\n## Customs\nDuties, taxes and inspection charges set by authorities are payable by the party named on the quotation.\n\n## Liability\nOur liability for loss or damage follows the convention that applies to the mode of transport (for example CMR for international road, the Montreal Convention for air and the Hague-Visby Rules for sea), unless cargo insurance was purchased.\n\n## Prices and VAT\nPrices are in pounds sterling unless the quotation says otherwise. VAT is added where it applies.\n\n## Governing law\nThese terms are governed by the law of England and Wales.\n\n*This text is a starting draft. Have it reviewed by a UK solicitor before publishing.*",
  },
];
