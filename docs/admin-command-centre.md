# Admin: operations command centre

What the admin does today, how it is built, and what is still open.

## Architecture (unchanged)

- Pages and server actions run in the Next.js app and use the Firebase Admin SDK. Every page calls `requireStaffPage(permission)` and every action calls `assertPerm(permission)`. Both read the role only from `authorized_users/{uid}`.
- `firestore.rules` keeps browsers out of all business data. A browser may only read its own authorization record, and the owner may manage staff access. This work did not open any collection to browsers.
- No Cloud Functions, new API routes or paid services were added.

## Modules

| Area | Route | Notes |
| --- | --- | --- |
| Operations | `/admin` | Shows real counts only. Every figure links to its filtered list. **Needs attention** is ranked P1–P3 and covers: exceptions, past-ETA, on hold, no update for 72 h, incomplete records, quote requests over 48 h, and new enquiries. Activity merges the audit log with incoming quote requests and enquiries. Analytics cover 30 days, 90 days or 12 months, and say when there is too little data. |
| Shipments | `/admin/shipments` | Search, stage or status, method, origin and destination country, booking dates, sortable columns, 50 per page. Uses the same URL filters as the map. |
| New shipment | `/admin/shipments/new` | Sender, recipient (internal), cargo and an internal note. A per-form request id makes resubmission return the first shipment instead of booking it twice. |
| Shipment workspace | `/admin/shipments/[id]` | Overview, sender and recipient, package, controlled status updates, a timeline whose events can be corrected (text, place and time, never status), map, notes, documents and the shipment's audit history. |
| Operations map | `/admin/map` | MapLibre with CARTO tiles. Shows origins, destinations, the last located update and offices, with clustering and a legend. The list and the map share one filter set and stay in sync. Road shipments are routed with OSRM. Everything else is drawn as a labelled straight line. "Refresh" and the optional one-minute refresh re-read the records; there is no live GPS. |
| Enquiries | `/admin/messages` and `/admin/messages/[id]` | Status moves new → in progress → handled. Internal notes and a link to the customer. |
| Customers | `/admin/customers` and `/admin/customers/[email]` | Built from shipments, quotes and enquiries, grouped by email. There is no separate collection, so nothing is duplicated. |
| Search | Ctrl/⌘ K | Prefix search on tracking numbers, references and emails, limited to what the role may see. Also jumps to any admin page. |

## Status rules

`SHIPMENT_TRANSITIONS` in `src/lib/domain.ts` is the single source of the status rules. `addEvent` re-checks it inside a Firestore transaction, writes the event and the shipment together, and records who made the change. Public tracking shows only the status, headline, details, place and time.

## Tests

- `npm run test:ops` covers transitions, groups, attention flags and filters.
- `npm run test:access` covers staff authorization.
- `npm run test:rules` covers Firestore rules (uses the emulator).

## Not done yet

- **Notification centre with read/unread state.** It needs a per-user record. For now the attention list and the sidebar badges (new quotes, new enquiries, delayed shipments) cover the same events.
- **Live Firestore listeners.** They would need browser read access to shipments in the rules. The map re-reads through the server instead.
- **Customer notes.** These would need a new collection keyed by email.
- **Full-text search on names.** Firestore has no full-text index. Name search works inside the directory, customer list and enquiry filters, not in Ctrl K.
- **Event locations.** An event appears on the map only when its location is written as "City, Country" and matches the offline city dataset. Other locations are shown as "not placed on the map".
- **Scale.** The operational views read up to 2,000 shipments in the chosen booking range, using field masks. If volumes pass that, add pre-computed counters.

## Public tracking dossier (`/track?n=…`)

- **Barcode:** Code 128 (set B) of the tracking number, generated as SVG by `src/lib/barcode.ts`. It's checked by the tests, but not yet scanned with a physical scanner.
- **Progress:** built from recorded events only (`src/lib/journey.ts`). Steps without an event are never shown as done. Customs appears only for international shipments or when a customs event exists.
- **Public payload** (`trackPublic`) includes:
  - city-level places;
  - shortened names;
  - package counts and measures;
  - handling flags and transport references that staff set under the shipment's details form;
  - the public events.

  It never includes addresses, contacts, cargo contents, notes, documents or staff identities.
- **Print:** "Print dossier" produces an A4 document. It uses a picture of the on-screen map, or a route diagram when the map hasn't loaded.

### Map provider

- **Tracking map:** MapLibre GL with **OpenFreeMap** vector styles (Liberty and Positron), served from `tiles.openfreemap.org`. openfreemap.org states that commercial use is allowed, with no API key, no registration and no view limits. There is no SLA; donations fund it. Nothing to configure. Attribution is shown on the map.
- **Road legs:** routed by the public OSRM demo server through `/api/geo/route`. The demo server is a best-effort public service. For heavy production traffic, self-host OSRM or move to a paid router.
- **Admin maps:** still use CARTO basemaps. CARTO's commercial terms couldn't be verified from this environment. Check them, or switch the admin maps to OpenFreeMap the same way.

## Notifications and errors

- **Toasts:** `toast.success|error|warning|info(title, { description, duration, action, id })` from `src/components/ui/toast.tsx`. The toaster is mounted once in the root layout.
  - It shows at most three at a time.
  - The same message within 4 s is merged into one.
  - Hover or focus pauses the countdown.
  - Errors are announced as alerts; everything else as status.
- **Errors:** `src/lib/errors.ts` maps Firebase Auth, Firestore, network and HTTP errors by code to short messages. `logError(operation, err)` logs the full error in development, and only the operation and code in production.
- **Admin forms** (`ActionForm`) report one toast per submission. Field errors stay beside their fields. An expired session signs out and returns to `/login?expired=1&next=…`.
