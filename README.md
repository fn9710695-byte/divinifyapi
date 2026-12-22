# Divinifyy

A multi-faith services marketplace, starting with the Islamic offering:
verified imams and scholars run their own storefronts, families book
services and buy products, Zakat and other giving stay in separate funds,
and everyone gets accurate prayer times.

This repository is the working foundation described in the architecture
document *Divinifyy 2.0 for Muslim users — product and system architecture*.

## What's in the box

| Path | What it is |
| --- | --- |
| `apps/api` | NestJS API: auth, scholars, storefronts, listings, bookings, orders, payments, ledger, giving, prayer times, admin |
| `apps/admin` | Separate admin website: approve scholar requests, products, orders, bookings and admin access |
| `apps/web` | Next.js website: five daily prayers with next-prayer countdown, monthly timetable, shop with cart and checkout, public storefronts (`/s/<slug>`), scholar search, Zakat calculator, seller dashboard (`/dashboard`) and admin panel (`/admin`) |
| `apps/customer` | Expo (React Native) customer app skeleton: prayer times, scholars, OTP sign-in |
| `apps/scholar` | Expo scholar app skeleton: bookings with accept, en route, start and finish codes |
| `packages/shared` | Types and rules shared everywhere: booking state machine, money helpers, Zakat calculator, seller plans and commission |

## Quick start

Requirements: Node 22, pnpm 10, Docker.

```bash
pnpm install
pnpm db:up                       # Postgres and Redis in Docker
cp .env.example apps/api/.env    # then edit values
pnpm --filter @divinifyy/shared build
pnpm --filter @divinifyy/api build
pnpm db:migrate
pnpm db:seed                     # admin, Shariah board member, an imam with a storefront, causes
pnpm db:seed:catalogue           # 42 shop products and 9 Quran classes with timetables (safe to re-run)
pnpm --filter @divinifyy/api dev # http://localhost:4000/api, API docs at /api/docs
pnpm --filter @divinifyy/web dev # http://localhost:3000 (proxies /api to :4000)
pnpm --filter @divinifyy/customer dev
```

With `OTP_DEV_MODE=true` the login code is returned in the API response and
logged, so no SMS provider is needed locally. Without Razorpay keys the API
issues fake checkout orders, and `POST /payments/dev/capture` marks one paid.

Seeded logins (request an OTP for these numbers): admin `+910000000001`,
Shariah board `+910000000002`, imam `+910000000003`. The seeded storefront is
at `http://localhost:3000/s/mufti-ahmed-hyderabad`.

## Deploy to Vercel (one project)

`vercel.json` uses Vercel Services to deploy the website and the API as a
single project on one domain: the website at `/` and the API at `/api`
(docs at `/api/docs`). The website reaches the API privately through a
service binding.

1. **Database.** Create a Postgres database, for example Neon from the Vercel
   Marketplace (Storage tab). Choose a region in India (Mumbai) if offered.
2. **Import the repo** in Vercel and pick the option to group the apps into a
   single project with **Services**. Keep Root Directory as `./`. In
   Settings > Build and Deployment, the framework must be **Services**.
3. **Environment variables** (Settings > Environment Variables):

   | Name | Value |
   | --- | --- |
   | `DATABASE_URL` | Your Postgres connection string (pooled, with `sslmode=require`) |
   | `JWT_SECRET` | A long random string (at least 32 characters) |
   | `OTP_DEV_MODE` | `true` while testing (codes come back in the response); `false` once Gmail or MSG91 is set up |
   | `GMAIL_USER`, `GMAIL_APP_PASSWORD` | Gmail address and app password that send sign-in codes by email (see "Email sign-in codes" below) |
   | `EMAIL_FROM_NAME` | Name shown as the sender of those emails (default `Divinifyy`) |
   | `ADMIN_EMAILS` | Your email (comma-separate several). These accounts become admins when they sign in at `/admin` |
   | `AUTO_APPROVE_PARTNERS` | Optional. Leave unset (or `true`) so new sellers, teachers and hafiz are approved at once and their products go live; set `false` to review them first. Home visits still need an admin to confirm police verification |
   | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | Razorpay test keys, then live keys |
   | `MSG91_AUTH_KEY`, `MSG91_OTP_TEMPLATE_ID` | Optional: SMS codes. Without them phone sign-in is off and people sign in by email |
   | `APP_ENV` | Leave empty until the real launch, then `production` |
   | `JOBS_SECRET` | Any random string; lets a scheduler call `POST /api/jobs/run` |

   Don't set `NEXT_PUBLIC_API_URL` or `API_PREFIX` on Vercel; the defaults
   (`/api`) are right.
4. **Database setup is automatic.** When the API starts it applies any new
   migrations (they are embedded in the code) and, if the shop has no
   listings yet, loads the starter catalogue of 42 products and 9 classes.
   Turn these off with `AUTO_MIGRATE=false` or `SEED_CATALOGUE=false`.
   Optional sample accounts (admin, Shariah board, an imam) still need:

   ```bash
   DATABASE_URL="postgres://..." pnpm db:seed
   ```

5. **Deploy.** Check `https://<your-domain>/api/health` returns `{"status":"ok"}`.
6. **Razorpay webhook:** point it at `https://<your-domain>/api/payments/webhooks/razorpay`
   with the events `payment.captured`, `order.paid` and `payment.failed`.
7. **Scheduled jobs:** every 15 minutes, call `POST /api/jobs/run` with the
   header `Authorization: Bearer <JOBS_SECRET>`, from Vercel Cron (set
   `CRON_SECRET` to the same value) or any external scheduler.

Without Razorpay keys the API runs in development payment mode (fake
orders, and `POST /api/payments/dev/capture`). That is fine for a private
preview, but set real keys before sharing the site: `APP_ENV=production`
refuses to start without them.

## Deploy to Netlify (one site)

`apps/web/netlify.toml` deploys the website with Netlify's Next.js runtime and
the API as a Netlify Function (`apps/api/netlify/functions/api.ts`) at `/api`.
A scheduled function (`jobs.ts`) runs the jobs every 15 minutes.

1. In Netlify: **Add new project > Import from Git**, pick this repository.
2. When it asks which project in the monorepo, choose **apps/web**. Leave
   **Base directory** empty (repository root) and set **Package directory**
   to `apps/web`. The build command and publish directory come from
   `apps/web/netlify.toml`, so leave those fields as detected.
3. Add environment variables: `DATABASE_URL`, `JWT_SECRET`, `OTP_DEV_MODE=true`,
   `JOBS_SECRET` (and Razorpay keys later). Leave `APP_ENV` empty.
4. Database setup is automatic on first start (see the Vercel section).
5. Deploy, then check `https://<site>.netlify.app/api/health`.

## Tests

```bash
pnpm --filter @divinifyy/shared test   # state machine, Zakat, commission
pnpm --filter @divinifyy/api test      # signatures, ledger rules, cart split, prayer times
pnpm --filter @divinifyy/api test:e2e  # full flows against a real Postgres (wipes divinifyy_test)
pnpm -r typecheck
```

CI runs all of these on every push and pull request.

## The 3D website

The site uses one shared WebGL canvas (React Three Fiber and drei `View`s) so
the hero scene, every product card and the product viewer are real 3D, drawn
from original procedural models in `apps/web/src/components/three` (no photos
or copied artwork). Flat items sway to keep their front in view; visitors can
turn and zoom products on the product page. Motion is reduced for people who
ask their device for less motion, and the site still works without WebGL.

If the website can't reach the API, or the shop has no products yet, it
shows the starter catalogue read-only ("Online ordering opens soon"), so
visitors never see an empty shop.

## Using the website

- **Admin** (`/admin`, sign in with an email listed in `ADMIN_EMAILS`): add a hafiz, imam or other scholar
  directly (already verified, optionally with their store), add products to any
  store (live immediately), review sellers' listings and approve applications.
- **Sellers and teachers** (`/dashboard`): open a store, add products (with a
  category) and classes (with days, start time, level, mode, audience, teacher
  and seats); they go live after review.
- **Classes** (`/classes`): a weekly timetable and filters. Families enrol by
  paying monthly fees through the cart; each enrolment takes one seat.
- **Customers**: browse `/shop`, add to cart, sign in with their phone and pay.
  Without Razorpay keys, checkout runs in test mode.

## Design decisions that matter

- **Money is a double-entry ledger.** Amounts are whole paise. Every payment,
  settlement and refund is a balanced journal entry. The database itself
  rejects unbalanced entries, entries that mix funds, and any edit or delete
  of ledger rows (`apps/api/drizzle/0001_ledger_rules.sql`).
- **Zakat never mixes.** Each fund (Zakat, Sadaqah, Fitrah, Qurbani, Lillah,
  operating) has its own accounts. Donations carry no commission. Causes and
  the funds they may receive are approved by users with the `SHARIAH_BOARD` role.
- **Money is held until the service is delivered.** Bookings are paid
  up front, held in `CUSTOMER_FUNDS_HELD`, and split between the scholar and
  platform commission only after completion and a 48-hour dispute window.
  No-shows and cancellations of paid bookings are refunded in full.
- **One booking state machine** (`packages/shared/src/booking-state.ts`) used
  by the API and apps. Every change is recorded in `booking_events`.
- **No double booking.** A Postgres exclusion constraint stops overlapping
  live bookings for the same scholar; unpaid bookings release their slot
  after 10 minutes.
- **Start and end codes.** Only the customer sees them; the scholar enters
  them to start and finish a visit, which proves the visit happened.
- **Marketplace, not inventory.** Each scholar has a storefront. A cart with
  items from several stores becomes one payment and one sub-order per seller,
  with commission from each seller's plan recorded at purchase time.
- **Neutral across schools.** Users and scholars choose their own school;
  search and Asr prayer time follow it.
- **Webhooks are verified and idempotent.** Razorpay signatures are checked
  in constant time and each event id is applied once.

## Not built yet

These are in the architecture document but outside this first foundation:

- Refresh tokens and session revocation (access tokens only, 15 minutes)
- Re-matching when a scholar declines, and automatic refunds if nobody accepts
- Live consultations (chat, audio, video) and per-minute wallet billing
- Ask-a-scholar Q&A, classes, Qurbani, janazah dispatch, mosque partner console
- Notifications (push, WhatsApp, SMS) and Ramadan alert scheduling
- Moon-sighting overrides for Hijri dates; a daily gold and silver rate feed
- KYC provider integration and document upload to an encrypted bucket
- Search service (OpenSearch), AI guide, analytics warehouse
- Payouts through Razorpay Route and daily reconciliation
- Infrastructure as code (Terraform) and deployment manifests

## Admin website (`apps/admin`)

A separate website just for admins, on its own address, not linked from the
shop. Admins sign in with their email and approve:

- **Hafiz and scholar requests**: approve (with police verification ticked) or reject
- **New products** that sellers add, before they appear in the shop
- **Orders**: approve paid orders, mark them shipped or delivered, cancel
  unpaid ones (stock is released) or refund paid ones before they ship
- **Bookings**: confirm paid bookings for the scholar, or refund them
- **Admin access requests**: anyone can sign in and ask to become an admin;
  an existing admin approves or rejects them

The first admin is whoever's email is in `ADMIN_EMAILS` on the API. After that,
admins can approve others from the site.

**Deploy it on Vercel as a second project:**

1. In Vercel, click **Add New → Project** and import the same GitHub repo.
2. Set **Root Directory** to `apps/admin`. Vercel reads `apps/admin/vercel.json`
   (Next.js, installs from the repo root).
3. Add one environment variable: `API_ORIGIN` = your main site's address, for
   example `https://divinifyy.vercel.app` (no `/api` at the end, no trailing slash).
4. Deploy. Optionally add a domain such as `admin.divinifyy.com`.

The admin site forwards `/api` calls to the main site, so it needs no keys or
database settings of its own. It tells search engines not to index it.

Locally: `pnpm --filter @divinifyy/admin dev` opens it on http://localhost:3100
(it uses the API on port 4000).

## Email sign-in codes with an email service (recommended)

Gmail often blocks sign-ins from hosting servers, because each request comes
from a new place. An email service made for apps is more reliable. Any service
with SMTP works; Brevo's free plan allows 300 emails a day.

1. Sign up at brevo.com (free).
2. Under **Senders, domains & dedicated IPs → Senders**, add and verify the
   address the codes should come from.
3. Under **SMTP & API → SMTP**, note the login and create an SMTP key.
4. In Vercel add: `SMTP_HOST` = `smtp-relay.brevo.com`, `SMTP_PORT` = `587`,
   `SMTP_USER` = the SMTP login, `SMTP_PASS` = the SMTP key, `EMAIL_FROM` = the
   verified sender address. Redeploy.

When these are set they are used instead of Gmail.

## Email sign-in codes (free, with Gmail)

People can sign in with a 6-digit code sent to their email, so you don't need
SMS or DLT registration to launch. The API sends the codes from a Gmail or
Google Workspace account over SMTP.

1. Use a separate account for this, for example `divinifyy.app@gmail.com`,
   not your personal one.
2. Turn on **2-Step Verification** for it (Google Account > Security).
3. Create an **app password**: Google Account > Security > 2-Step
   Verification > App passwords (or go to
   https://myaccount.google.com/apppasswords). Name it "Divinifyy API" and
   copy the 16-letter password.
4. In Vercel (or Netlify), add `GMAIL_USER` = that address and
   `GMAIL_APP_PASSWORD` = the app password, then redeploy. Never put the app
   password in the code or in chat.
5. Set `OTP_DEV_MODE` to `false` so codes are emailed, not shown on screen.

Google limits how many emails one account can send a day (Google Workspace:
2,000 a user; free Gmail accounts have their own limit), and the limits can change. That is plenty
for a launch. When sign-ins grow, move to a transactional email service (for
example Amazon SES, Brevo or Resend): only `src/auth/email.ts` changes.

Admins can add a hafiz or scholar with an email address, a phone number or
both; the scholar signs in with whichever they were given.

## Before production

- Have a lawyer and chartered accountant review GST, TCS and TDS duties as an
  e-commerce operator, 80G receipts, FCRA rules for foreign donors, and
  DPDP Act compliance.
- Have the Shariah advisory board approve the Zakat rules in
  `packages/shared/src/zakat.ts` and set `ZAKAT_RULES_VERSION`.
- Set up Gmail sign-in codes (above), or register SMS templates under India's DLT rules and add the MSG91 keys.
- Turn `OTP_DEV_MODE` off (the API refuses to start in production with it on).
