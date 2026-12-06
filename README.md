# Tidewell Logistics

Public website and staff operations admin for a freight forwarder, on Next.js 16 and Firebase.

- **Public site:** services, how it works, contact, live tracking, and a four-step quote request with a CARTO map and road routing. Customers have no accounts: each quote has a private link for viewing, accepting or declining it.
- **Admin (staff only, by invitation):**
  - quote pricing from rate cards, then conversion to a shipment with a tracking number
  - shipment milestones and documents
  - staff access, email log with retry, messages and an audit log
  - editable content: services, settings, FAQs, testimonials, legal pages

Every business rule is enforced on the server. Browsers talk to Firestore for one thing only, staff authorization (section 4); everything else is closed to them by the security rules.

---

## 1. Set up Firebase (once)

In the [Firebase console](https://console.firebase.google.com/) for project `logistics-d3158`:

1. **Authentication → Sign-in method:** enable **Email/Password** and **Google** (details in section 4).
2. **Firestore Database:** create a database in production mode. Pick a UK or European region (for example `europe-west2`, London); it can't be changed later.
3. **Storage** (for uploaded documents): enable it. New projects may need the Blaze plan for this. If you'd rather not, set `STORAGE_DRIVER=local` and files go to `./storage` on the server's disk. That suits a single server only.
4. **Project settings → Service accounts → Generate new private key.** Save the file as `service-account.json` in the project root. It's git-ignored; never commit it or send it to anyone.
5. Deploy the security rules (section 4, step 7, also shows how to paste them in the console instead):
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
| `STORAGE_DRIVER` | `firebase` (default) or `local`. |

Secrets never use the `NEXT_PUBLIC_` prefix, so they never reach the browser.

### On Vercel

`.env.local` and `service-account.json` are never uploaded, so set the variables in **Vercel → your project → Settings → Environment Variables** (Production, and Preview if you use it), then **redeploy**. `NEXT_PUBLIC_*` values are built into the pages, so a change needs a new deployment.

- All six `NEXT_PUBLIC_FIREBASE_*` values: copy them from `.env.local`. Without them the sign-in pages say "Sign-in isn't set up on this site yet".
- `NEXT_PUBLIC_SITE_URL`: your Vercel or real domain, e.g. `https://yourdomain.com`.
- `FIREBASE_SERVICE_ACCOUNT_BASE64`: the service account file as one base64 line (not `_PATH`). Without it the site shows built-in content, but quotes, tracking, contact messages and staff sign-in can't reach the database. Make the line in PowerShell, from the project folder:
  ```powershell
  [Convert]::ToBase64String([IO.File]::ReadAllBytes("service-account.json")) | Set-Clipboard
  ```
- `EMAIL_PROVIDER` (`resend` or `smtp`) with its keys, and `EMAIL_FROM`. `file` is refused in production.
- `CRON_SECRET`, and `STORAGE_DRIVER=firebase` (Vercel has no lasting disk, so `local` won't keep files).

Then add the Vercel domain under Firebase **Authentication → Settings → Authorized domains** (section 4, step 6), or Google sign-in is refused there.

## 3. Run

```powershell
npm install
```
```powershell
npm run dev
```

The site runs on http://localhost:3100 (`PORT` overrides it). `npm install` also copies the MapLibre map worker into `public/vendor/`.

Optional: copy the starting services, legal drafts and settings into Firestore.

```powershell
npm run db:seed
```

The seed never overwrites content that already exists. Without it, the site shows built-in defaults until staff save their own in **Admin → Website content**.

Other scripts: `npm run typecheck`, `npm run build`, `npm start`, `npm run test:access` (the access decision) and `npm run test:rules` (the security rules, in the emulator).

## 4. Staff sign-in and access

There is no public sign-up and there are no customer accounts. Only people on the staff list, `authorized_users` in Firestore, get into the admin. They sign in at `/login` with **Google** or with **email and password**.

### How a sign-in is checked

1. **Firebase signs the person in** in the browser, with Google or with email and password. That proves who they are. It doesn't let them in.
2. **The browser reads `authorized_users/{their UID}`** with the Firestore SDK. The security rules let a person read their own record and no one else's. While it loads, the page shows "Verifying your access…". Then it opens the admin, shows a refusal, or shows a retry screen if the lookup failed. A failed lookup never counts as access.
3. **The server checks the same record again.** The browser sends its Firebase ID token to the existing `/api/auth/session` endpoint. The server verifies the token and reads the record with the Admin SDK. Only then does it set the session cookie. Every admin page and action reads the record again on each request.
4. **While the admin is open, the browser watches the person's record.** If the owner disables or revokes them, the open admin closes within seconds. Their next server request is refused straight away.

The decision is one function, `evaluateAccess` in `src/lib/staff-access.ts`, shared by the browser, the server and the tests. `firestore.rules` mirrors it. Access needs all of these:

- the record exists;
- its status is `active`;
- its role is a known one;
- the sign-in method is in `allowedProviders`;
- the account's email equals the recorded email.

**Why the server check stays.** The admin reads quotes, shipments and messages on the server with the Admin SDK, which bypasses security rules. If the server didn't check the record, anyone with a Firebase account could get those pages. This uses only the session endpoint the app already had. It adds no Cloud Functions, Cloud Run, new endpoints or middleware, and it runs on the free Spark plan.

### Firebase Console steps (you do these, once)

These can't be done from the code. Nothing here has been configured for you.

1. **Web app.** Go to Project settings → General → Your apps and check that a web app exists. Its config must match the `NEXT_PUBLIC_FIREBASE_*` values in `.env.local`. For `logistics-d3158` it already does.
2. **Email/Password.** Go to Authentication → Sign-in method → Email/Password → Enable. Leave "Email link (passwordless sign-in)" off.
3. **Google.** Go to Authentication → Sign-in method → Google → Enable, and choose a project support email.
4. **One account per email.** Go to Authentication → Settings → User account linking and keep **"Link accounts that use the same email"** selected. Without it, one person's Google and password sign-ins become two accounts with two UIDs.
5. **Turn off public sign-up, if your project offers it.** Look under Authentication → Settings → User actions, and untick **"Enable create (sign-up)"** if it's there. It may not appear on every project or plan. Check yours.
   - With sign-up off, nobody can create a Firebase account from the browser, including through a first Google sign-in. New staff are then added in the console (step 9, option A).
   - With sign-up on, anyone can create a Firebase account. That account gets nothing: no record means no admin and no data. It still shows up under Authentication → Users. See "Limitations" below.
6. **Authorized domains.** Go to Authentication → Settings → Authorized domains. `localhost` is there by default. Add your production domain, or Google sign-in won't work on it.
7. **Firestore and rules.** Create the Firestore database in production mode (section 1). Then publish the rules, either way:
   - in the console: open Firestore Database → Rules, paste all of `firestore.rules` from this repo, and click **Publish**; or
   - with the CLI: `npx firebase-tools deploy --only firestore:rules,storage`.

   Until the new rules are published, the sign-in check can't read the staff list, and every sign-in ends on "We couldn't confirm your access".
8. **Password reset email (optional).** Go to Authentication → Templates → Password reset to set the sender name and wording. Firebase sends this email itself, from `noreply@<project>.firebaseapp.com` unless you add a custom domain there.
9. **Add the first owner.** This is the only time you have to type a record by hand.
   1. Get an account and its UID, with either option:
      - **Option A:** go to Authentication → Users → **Add user**, enter your email and a temporary password, then copy the **User UID** from the list. Afterwards, use "Forgot your password?" on `/login` to choose your own password.
      - **Option B**, only while sign-up is on: sign in at `/login` with Google. You'll see "Access … is restricted" with an **account reference**. That's your UID; copy it.
   2. Go to Firestore Database → **Start collection** and name it `authorized_users`. Set the **Document ID** to the UID, then add exactly these fields:

      | Field | Type | Value |
      | --- | --- | --- |
      | `email` | string | your email, **all lowercase** |
      | `displayName` | string | your name |
      | `role` | string | `super_admin` |
      | `status` | string | `active` |
      | `allowedProviders` | array | `password` and/or `google.com` (strings) |
      | `createdAt` | timestamp | now |
      | `updatedAt` | timestamp | now |
      | `createdBy` | string | your email, lowercase |
      | `updatedBy` | string | your email, lowercase |

      Don't add other fields. The rules reject records with unknown fields, so a stray field would block later edits from the admin. The server adds `lastSignInAt` itself.
   3. Sign in at `/login`. You land in the admin.

**Not used, on purpose:** Identity Platform blocking functions (`beforeUserCreated`, `beforeUserSignedIn`), Cloud Functions and custom claims. Blocking functions are Cloud Functions, which need the paid Blaze plan. This project is built for client-side Firebase on the free tier. The role is read from the `authorized_users` record by the rules and by the server, so custom claims aren't needed. What that leaves open is listed under "Limitations".

### Code side (done in this repository)

- `/login`: Google, email and password, show/hide password, "Forgot your password?", and loading, validation and error states. It has no sign-up link.
- "Verifying your access…" screen; refusal pages at `/access-denied`: not authorized, turned off, could not check. They show the account reference to send to the owner.
- `src/lib/staff-access.ts` for the decision, `src/components/auth/*` for the browser side, and `src/lib/server/auth.ts` plus `src/app/api/auth/session/route.ts` for the server side.
- **Admin → Staff access** (owner only): add people by UID, change role, status and methods. **Admin → My sign-in methods**: link Google or a password to your one account.
- `firestore.rules`: own record readable; only the owner manages the list; everything else denied.
- `/portal`, `/register` and `/verify-email` redirect to `/track`, `/quote` and `/login`. The old customer portal is kept in `archive/` and isn't built.

### Adding, changing and removing staff

- **Add someone** (owner, in **Admin → Staff access**):
  1. Get their account and UID the same way as step 9: you add them in the console, or they sign in once with Google and send you the account reference.
  2. Enter the UID, email, name, role and allowed methods.
  3. They can sign in straight away. Give each person their own account; never share one.
- **Change a role or methods.** Do it in Staff access. It applies on their next request and in any open admin within seconds.
- **Remove access.** Set the status to `disabled` (temporary) or `revoked`. Their open admin closes and the server refuses them. To also stop them signing in to Firebase at all, go to Authentication → Users → ⋮ → **Disable account**.
- **Nobody can edit their own record**, the owner included, so no one can raise their own role or turn their own access back on. To change the owner's record, use the Firebase Console (or a second `super_admin`).
- **Linking Google and a password.** The person signs in, then opens **Admin → My sign-in methods**.
  - A Google account for a different email is refused.
  - If sign-in says "an account already exists with a different sign-in method", they sign in with their password once. Google is then linked to that same account.
  - Nothing is ever merged automatically.
- **Two accounts for one person.** Staff access warns when two UIDs share an email. Keep the UID that has the record. Delete the other in Authentication → Users. The person then links the method they lost through **My sign-in methods**. Firebase can't merge two existing accounts, so don't try to copy one into the other.
- **Upgrading from the old customer-and-staff version.** Roles stored on `users/{uid}` no longer grant anything. Add an `authorized_users` record for every staff member who should keep access. `BOOTSTRAP_SUPER_ADMINS` and `npm run db:seed -- --admin` are retired.

### Testing checklist

Run these against your project after the console steps. Use a second browser profile for the "someone else" cases.

- [ ] Signed out, open `/admin` → `/login?next=/admin`; no admin content shows, not even briefly.
- [ ] Owner signs in with Google → "Verifying your access…" → admin. Same with email and password.
- [ ] An account with no record → "Access to the administration portal is restricted", with the account reference; "Sign out" returns to sign-in.
- [ ] Set a record's status to `disabled` → "Access for this account is turned off". Do the same with `revoked`.
- [ ] Turn the network off during verification → "We couldn't confirm your access" with **Try again**; never the admin.
- [ ] Remove `google.com` from someone's `allowedProviders` → their Google sign-in is refused, and their password still works.
- [ ] With an admin open in one window, disable that person in Staff access from another → the open admin closes within a few seconds.
- [ ] Refresh and deep links (`/admin/quotes`) keep working while signed in. Sign out → back to `/login`, and `/admin` is refused.
- [ ] Wrong password → "That email and password don't match." No sign-up link anywhere.
- [ ] Forgot password → the same message whether or not the account exists. The email arrives and the link returns to `/login`.
- [ ] A staff member, not the owner, can't open Staff access. In Firestore → Rules → **Rules Playground**, simulate an `update` of `authorized_users/<their UID>` signed in as them: it's denied. Simulate a `get` of someone else's record: it's denied too.
- [ ] Link Google from **My sign-in methods**. Then sign in each way and check that the account reference (UID) is the same.
- [ ] `npm run test:access` prints "16 checks passed".
- [ ] `npm run test:rules` prints "41 passed, 0 failed". It runs `firestore.rules` in the local emulator, offline, against a `demo-` project. It needs Java 21+; a portable JDK unzipped into `.tools/jdk-*` (git-ignored) is picked up automatically.

### Limitations of a client-side-only setup

- **Account creation can't be fully blocked without blocking functions.** Unless step 5 is available and done, anyone can create a Firebase Auth account. Such an account can't read any data or open any admin page, but it does exist in your user list.
- **The browser check is only for the screens.** The browser decides what to show; the security rules and the server decide what anyone can read. Someone who edits the page code in their browser still gets nothing from the server or Firestore without a valid record.
- **The role names live in two places**, `src/lib/rbac.ts` and `firestore.rules`. Change both together.
- **Revocation is immediate on the server and within seconds in an open admin.** A Firebase ID token already issued stays valid for up to an hour, but without a record it opens nothing. To end the Firebase sign-in too, disable the account in the console.
- **Google and existing password accounts.** For Gmail addresses, Firebase may replace an unconfirmed password with the Google sign-in when that person first uses Google. Same UID, so access is unaffected; the person can add a password again in **My sign-in methods**. Check this with a Google Workspace address too, as providers differ.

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
| Site content | ✓ | ✓ | | | | |
| Audit log | ✓ | ✓ | | | | |
| Revenue figures | ✓ | ✓ | | | | ✓ |
| Staff access (who signs in, role, methods) | ✓ | | | | | |

The matrix lives in `src/lib/rbac.ts`, and every server action checks it. The role names are repeated in `firestore.rules` (`knownRole`); change both together.

## 6. Quote to delivery

1. A visitor sends a quote request (`QT-2026-000001`). They get a confirmation email with the quote's private link, and the addresses under **Admin → Website content → "Send admin notifications to"** get an alert.
2. Staff open it, then prepare a quotation: line items and validity. A rate card can pre-fill an estimate from chargeable weight, but nothing is sent until a person reviews it.
3. The customer accepts or declines from the private link; staff can also record an acceptance given by phone.
4. Converting an accepted quote creates a shipment (`SH-2026-000001`) with a tracking number (`TW` + 10 digits + a check digit) and emails a booking confirmation.
5. Staff add milestones. Each one updates the public tracking page and, unless turned off, emails the customer.

Shipment documents are for staff only (downloads check `shipments.view`); send customers what they need by email.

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
- **Templates:** preview all 14 in **Admin → Email dispatch** (template previews). Each is in `src/lib/email/templates.ts`.

## 8. Maps and places

- **Countries and cities** come from the `country-state-city` dataset, served through `/api/locations/*`. Picking a country loads only its cities. A town that isn't listed can be typed in and is marked as manual.
- **Map:** MapLibre with the CARTO Voyager basemap, © OpenStreetMap contributors and © CARTO. Check CARTO's terms for your traffic level.
- **Routing:** road routes come from the public OSRM demo server. Air and sea draw a straight great-circle line, labelled as direction only. For production traffic, self-host OSRM or use a paid router; the demo server has no uptime guarantee.
- **Geocoding:** Nominatim, proxied, cached and throttled to 1 request a second as its policy requires. For heavier use, switch to a commercial geocoder.

## 9. Security notes

- Staff sessions use an httpOnly, secure, 5-day `__session` cookie, checked against revocation and against `authorized_users/{uid}` on every request.
- JSON endpoints check the request's origin. Forms carry a honeypot, and public endpoints are rate limited per IP.
- The rate limiter keeps counts in memory, which is per server instance. Behind several instances, move it to a shared store such as Redis or Firestore counters.
- Uploads: PDF, images, Word and Excel files only, checked by their actual bytes. Limits are 10 MB a file and 5 a request. Downloads go through `/api/files`, which checks the staff permission.
- The public tracking page shows status and milestones only: no names, addresses or contacts.

## 10. Before going live

Replace these placeholders in **Admin → Website content**:

- [ ] **Company name.** "Tidewell Logistics" is a working name.
- [ ] **Contact emails** use `.example` addresses. Set real ones, and set **"Send admin notifications to"** so staff alerts reach a real inbox.
- [ ] **Phone numbers and WhatsApp:** none are set. The WhatsApp button stays hidden until a number is added.
- [ ] **Office and hours.** The Birmingham office district (Digbeth) and the opening hours are assumptions.
- [ ] **Currency.** New rate cards and quotations default to GBP; any rate cards already saved keep their own currency.
- [ ] **Photographs and the hero film** are stand-ins from Wikimedia Commons, credited on /credits. Swap in your own in `public/photos/` and `public/video/` (a 10–15 s silent loop, WebM + MP4, about 1.5 MB, plus a poster JPG) and update `src/lib/photo-credits.json`.
- [ ] **Legal pages** are drafts. Have them reviewed.
- [ ] **Rate cards** start empty. Set them in **Admin → Rate cards** before using estimates.
- [ ] **Stats and testimonials** stay hidden until you add real ones.
- [ ] `EMAIL_PROVIDER` set to `resend` or `smtp`, with a verified sending domain.
- [ ] Email retry endpoint scheduled (section 7).

## Project layout

```
src/app/(site)       public pages: home, services, quote, track, about, contact, legal, staff sign-in, access refused
src/app/admin        operations admin + server actions (admin/actions.ts)
src/app/api          locations, geo, quotes, auth session, files, contact, cron, webhooks
src/lib/server       auth, quotes, shipments, content, files, rate limit, audit (server only)
src/lib/email        providers, templates, queue
src/lib/rbac.ts      roles and permissions
src/lib/staff-access.ts  the access decision (shared by browser, server and tests)
src/components/auth  sign-in checks, access screens, admin gate, sign-in methods
src/components       site, forms, map, admin, ui
firestore.rules      own authorization record + owner manages the list; all else denied
scripts/             seed, map-worker copy, test-staff-access
archive/             the removed customer portal, kept for reference (not built)
```
