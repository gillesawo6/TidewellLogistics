# Tidewell Logistics

Public website, customer portal and operations admin for a freight forwarder, on Next.js 16 and Firebase.

- **Public site:** services, how it works, contact, live tracking, and a four-step quote request with a CARTO map and road routing.
- **Customer portal:** quotes (accept or decline a quotation), shipments with timelines and documents, notifications and email preferences.
- **Admin:**
  - quote pricing from rate cards, then conversion to a shipment with a tracking number
  - shipment milestones and documents
  - customers, staff roles, email log with retry, messages and an audit log
  - editable content: services, settings, FAQs, testimonials, legal pages

Every rule is enforced on the server. Browsers never talk to Firestore or Storage directly.

---

## 1. Set up Firebase (once)

In the [Firebase console](https://console.firebase.google.com/) for project `logistics-d3158`:

1. **Authentication → Sign-in method:** enable **Email/Password**.
2. **Firestore Database:** create a database in production mode. Pick the region closest to your customers; it can't be changed later.
3. **Storage** (for uploaded documents): enable it. New projects may need the Blaze plan for this. If you'd rather not, set `STORAGE_DRIVER=local` and files go to `./storage` on the server's disk. That suits a single server only.
4. **Project settings → Service accounts → Generate new private key.** Save the file as `service-account.json` in the project root. It's git-ignored; never commit it or send it to anyone.
5. Deploy the security rules, which deny all direct client access:
   ```powershell
   npx firebase-tools login
   ```
   ```powershell
   npx firebase-tools deploy --only firestore:rules,firestore:indexes,storage
   ```
6. **Authentication → Settings → Authorized domains:** add your production domain when you deploy.

## 2. Configure

Copy `.env.example` to `.env.local` and fill it in. `.env.local` already holds the public web config for this project.

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_FIREBASE_*` | Web app config. Public by design; access is controlled by the rules and the server. |
| `NEXT_PUBLIC_SITE_URL` | Absolute URL used in emails, the sitemap and share tags. |
| `FIREBASE_SERVICE_ACCOUNT_PATH` / `_BASE64` | Admin credentials. Use `_BASE64` on hosts without a file system. **Server only.** |
| `EMAIL_PROVIDER` | `resend`, `smtp` or `file`. `file` writes messages to `.mail-outbox/` for development and is refused in production. |
| `EMAIL_FROM` | Sender, e.g. `Tidewell Logistics <no-reply@yourdomain.com>`. The domain must be verified with your provider. |
| `RESEND_API_KEY`, `RESEND_WEBHOOK_SECRET` | Resend credentials, plus the signing secret for delivery and bounce webhooks. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | SMTP credentials if you use SMTP instead. |
| `CRON_SECRET` | Long random string protecting the email retry endpoint. |
| `BOOTSTRAP_SUPER_ADMINS` | Comma-separated emails that become Super Administrator at first sign-in, once the address is verified. |
| `STORAGE_DRIVER` | `firebase` (default) or `local`. |

Secrets never use the `NEXT_PUBLIC_` prefix, so they never reach the browser.

## 3. Run

```powershell
npm install
```
```powershell
npm run dev
```

The site runs on http://localhost:3100 (`PORT` overrides it). `npm install` also copies the MapLibre map worker into `public/vendor/`.

Optional: copy the starting services, legal drafts and settings into Firestore, and make your account the first administrator. Register on the site first.

```powershell
npm run db:seed -- --admin you@yourcompany.com
```

The seed never overwrites content that already exists. Without it, the site shows built-in defaults until staff save their own in **Admin → Website content**.

Other scripts: `npm run typecheck`, `npm run build`, `npm start`.

## 4. First administrator

Pick one:

- Put your email in `BOOTSTRAP_SUPER_ADMINS`, register, verify the email and sign in, or
- run `npm run db:seed -- --admin <email>` after registering.

From then on, assign staff roles in **Admin → Staff and roles**. Staff register on the site like customers, then a Super Administrator changes their role. A role change signs that person out everywhere, so the new role applies straight away.

## 5. Roles

| Permission | Super admin | Admin | Ops manager | Logistics | Support | Finance |
| --- | :-: | :-: | :-: | :-: | :-: | :-: |
| View quotes and shipments | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Price and send quotations | ✓ | ✓ | ✓ | | | ✓ |
| Convert a quote to a shipment | ✓ | ✓ | ✓ | | | |
| Create shipments | ✓ | ✓ | ✓ | | | |
| Update milestones and documents | ✓ | ✓ | ✓ | ✓ | | |
| Rate cards | ✓ | ✓ | ✓ | | | ✓ |
| Messages, email log | ✓ | ✓ | ✓ | | ✓ | |
| Retry failed emails | ✓ | ✓ | ✓ | | ✓ | |
| Suspend customers | ✓ | ✓ | | | | |
| Site content | ✓ | ✓ | | | | |
| Audit log | ✓ | ✓ | | | | |
| Revenue figures | ✓ | ✓ | | | | ✓ |
| Staff roles | ✓ | | | | | |

Customers see only their own records. The matrix lives in `src/lib/rbac.ts`, and every server action checks it.

## 6. Quote to delivery

1. A visitor or customer sends a quote request (`QT-2026-000001`). They get a confirmation email, and the addresses under **Admin → Website content → "Send admin notifications to"** get an alert.
2. Staff open it, then prepare a quotation: line items and validity. A rate card can pre-fill an estimate from chargeable weight, but nothing is sent until a person reviews it.
3. The customer accepts or declines. Guests can do this from the link in their email; staff can also record an acceptance given by phone.
4. Converting an accepted quote creates a shipment (`SH-2026-000001`) with a tracking number (`TW` + 10 digits + a check digit) and emails a booking confirmation.
5. Staff add milestones. Each one updates the public tracking page and, unless turned off, emails the customer.

Guests who later register with the same verified email get their earlier quotes in the portal.

## 7. Email

Messages go into a Firestore queue (`emails`). Each one is sent right after the request finishes, so it never slows the page.

- **Idempotency:** each message has a key (for example `shipment:<id>:booked`), so a retry or double click never sends twice. Resend also receives the key as `Idempotency-Key`.
- **Retries:** failed sends retry after 1, 5, 15, 60 and 240 minutes, then stop. Something must call the retry endpoint every few minutes:
  ```
  POST https://yourdomain.com/api/cron/emails
  Authorization: Bearer <CRON_SECRET>
  ```
  Use Vercel Cron, Cloud Scheduler, GitHub Actions or any uptime pinger that can send a header.
- **Delivery status:** with Resend, add a webhook to `https://yourdomain.com/api/webhooks/resend` for the delivered, bounced and complained events. Put its signing secret in `RESEND_WEBHOOK_SECRET`.
- **Templates:** preview all 16 in **Admin → Email dispatch** (template previews). Each is in `src/lib/email/templates.ts`.

## 8. Maps and places

- **Countries and cities** come from the `country-state-city` dataset, served through `/api/locations/*`. Picking a country loads only its cities. A town that isn't listed can be typed in and is marked as manual.
- **Map:** MapLibre with the CARTO Voyager basemap, © OpenStreetMap contributors and © CARTO. Check CARTO's terms for your traffic level.
- **Routing:** road routes come from the public OSRM demo server. Air and sea draw a straight great-circle line, labelled as direction only. For production traffic, self-host OSRM or use a paid router; the demo server has no uptime guarantee.
- **Geocoding:** Nominatim, proxied, cached and throttled to 1 request a second as its policy requires. For heavier use, switch to a commercial geocoder.

## 9. Security notes

- Sessions use an httpOnly, secure, 5-day `__session` cookie, checked against revocation on every request.
- JSON endpoints check the request's origin. Forms carry a honeypot, and public endpoints are rate limited per IP.
- The rate limiter keeps counts in memory, which is per server instance. Behind several instances, move it to a shared store such as Redis or Firestore counters.
- Uploads: PDF, images, Word and Excel files only, checked by their actual bytes. Limits are 10 MB a file and 5 a request. Downloads go through `/api/files`, which checks ownership.
- The public tracking page shows status and milestones only: no names, addresses or contacts.

## 10. Before going live

Replace these placeholders in **Admin → Website content**:

- [ ] **Company name.** "Tidewell Logistics" is a working name.
- [ ] **Contact emails** use `.example` addresses. Set real ones, and set **"Send admin notifications to"** so staff alerts reach a real inbox.
- [ ] **Phone numbers and WhatsApp:** none are set. The WhatsApp button stays hidden until a number is added.
- [ ] **Office and hours.** The Douala office (Bonanjo) and its opening hours are assumptions.
- [ ] **Photographs and the hero film** are stand-ins from Wikimedia Commons, credited on /credits. Swap in your own in `public/photos/` and `public/video/` (a 10–15 s silent loop, WebM + MP4, about 1.5 MB, plus a poster JPG) and update `src/lib/photo-credits.json`.
- [ ] **Legal pages** are drafts. Have them reviewed.
- [ ] **Rate cards** start empty. Set them in **Admin → Rate cards** before using estimates.
- [ ] **Stats and testimonials** stay hidden until you add real ones.
- [ ] `EMAIL_PROVIDER` set to `resend` or `smtp`, with a verified sending domain.
- [ ] Email retry endpoint scheduled (section 7).

## Project layout

```
src/app/(site)       public pages: home, services, quote, track, about, contact, legal, sign-in
src/app/portal       customer portal
src/app/admin        operations admin + server actions (admin/actions.ts)
src/app/api          locations, geo, quotes, auth session, files, contact, cron, webhooks
src/lib/server       auth, quotes, shipments, content, files, rate limit, audit (server only)
src/lib/email        providers, templates, queue
src/lib/rbac.ts      roles and permissions
src/components       site, forms, map, admin, ui
firestore.rules      deny-all rules (server uses the Admin SDK)
scripts/             seed, map-worker copy
```
