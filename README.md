# Passentry

Passentry is a full-stack college festival ticketing, payments, and QR gate-admission platform. It pairs a **React + Vite PWA** frontend with an **Express + MongoDB** backend served from a single origin in production.

---

## Table of Contents

- [Features](#features)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Prerequisites](#prerequisites)
- [Quick Start](#quick-start)
- [Isolated Demo Mode](#isolated-demo-mode)
- [Environment Variables](#environment-variables)
- [Available Scripts](#available-scripts)
- [Student Offers & Group Bookings](#student-offers--group-bookings)
- [On-Demand Demo Festival Rollover](#on-demand-demo-festival-rollover)
- [Testing](#testing)
- [Deployment](#deployment)
- [Security Notes](#security-notes)

---

## Features

### Student Portal
- **Hero & Event Discovery** — Asymmetric bento event mosaic with live DB stats, inline hero search, category/venue/date (IST)/price/availability filters, URL-synced pagination, and a festival schedule view.
- **Smart Fest Planner** — Build a clash-free personal festival schedule around budget, breaks, and existing bookings, with calendar (`.ics`) export.
- **Event Checkout & Group Bookings** — Single and group (`3+` students) ticket checkout powered by **Razorpay**, with 10-minute seat/offer holds, HMAC payment verification, and webhook reconciliation.
- **Student Perks** — View active Early Bird and Group Squad offers created by admins with automatic non-stacking best-discount checkout and unified vertical event cards across desktop and mobile.
- **Offline-Ready Ticket Wallet** — Personal HMAC-signed QR passes, downloadable PDF tickets, active/past tabs, group invitation confirmations, and order history. Passes stay available offline once opened online in the browser.
- **Navigation & Loading UX** — Global scroll-to-top on route changes (preserving `#hash` anchor navigation and browser back/forward scroll restoration), reusable shimmer skeletons, circular `PageSpinner`, and in-flight GET request deduplication.

### Admin Dashboard
- **Analytics & Reporting** — Live KPIs, revenue and registration metrics, attendee directories, and CSV exports.
- **Event Management** — Create, edit, publish, upload cover posters, assign gatekeepers, and permanently cancel events (with reason and confirmation while keeping payment records intact).
- **Offers & Discounts** — Create, edit, toggle, and delete **Early Bird** and **Group Squad** offers with strict backend validation and redemption history tracking.
- **User Management** — Inspect student and staff directories and suspend/reactivate accounts (immediately revoking active sessions on suspension).
- **Bookings & Reconciliation** — Monitor orders, holds, and manually reverify captured payments.

### Gatekeeper Portal
- **Camera QR Scanner** — Real-time QR scanning with `jsQR`, flash toggle, single-use validation, duplicate-entry detection (`ALREADY_USED`), and expired/cancelled pass checks.
- **Scan History & Gate Status** — Searchable check-in logs, gate overview stats, and CSV export.

---

## Tech Stack

| Layer | Technologies |
|---|---|
| **Frontend** | React 18, React Router 7, Vite 7, Tailwind CSS 3, Radix UI Select, `vite-plugin-pwa`, `jsQR`, `qrcode.react`, `react-toastify` |
| **Backend** | Node.js 24, Express 4, Mongoose 9, Zod 4, Helmet 9, `express-rate-limit`, Multer 2, Sharp, PDFKit, `qrcode`, `bcryptjs`, `jsonwebtoken` |
| **Database** | MongoDB Replica Set (required for transactions — e.g., MongoDB Atlas or local replica set) |
| **Payments** | Razorpay Checkout + HMAC signature & webhook verification |

---

## Project Structure

```text
Passentry/
├── client/                    # React + Vite PWA frontend
│   ├── public/                # Static icons, manifest, fonts, and event posters
│   ├── src/
│   │   ├── api/               # Fetch client helper with in-flight GET deduplication
│   │   ├── components/        # Feature-grouped components (auth, events, layout, offers, planner, ui)
│   │   ├── context/           # AuthContext and ThemeContext
│   │   ├── hooks/             # Reusable hooks (useApi, useRefresh, menu helpers)
│   │   ├── pages/             # Role-grouped pages + colocated CSS (student, admin, gatekeeper, auth, shared)
│   │   ├── styles/            # Global stylesheets
│   │   ├── utils/             # Formatting, planner, IST date, checkout, and role helpers
│   │   ├── App.jsx            # Routes and role guards
│   │   └── main.jsx           # App entry and global style imports
│   ├── test/                  # Planner unit tests
│   └── vite.config.js         # Vite + PWA + dev proxy configuration
├── server/                    # Express + MongoDB API backend
│   ├── assets/fonts/          # Bundled Space Mono TTF fonts for PDF tickets
│   ├── scripts/               # create-user, seed-demo, dev-demo, demo-binary helpers
│   ├── src/
│   │   ├── config/            # Env validation, DB connection, admin bootstrap
│   │   ├── middleware/        # Auth guards, Helmet/CORS/rate-limits, Zod schemas
│   │   ├── models/            # Mongoose schemas (User, Event, Order, Ticket, Offer, BookingGroup, ScanLog)
│   │   ├── routes/            # REST endpoints (auth, events, orders, tickets, offers, groups, admin, scanner, webhook)
│   │   ├── services/          # Booking, payments, offers, attendees, demoFestival rollover
│   │   └── utils/             # Crypto/HMAC, Razorpay, IST time helpers
│   ├── test/                  # API and Playwright browser E2E test suites
│   ├── .env.example           # Environment variable template (safe to commit)
│   ├── start.js               # Entry point
│   └── verify.mjs             # E2E API verification runner
├── scripts/dev.js             # Coordinated local dev launcher
├── shared/email.mjs           # Shared email format validator (accepts any valid email)
├── docs/                      # Design references and photography notes
├── Dockerfile                 # Multi-stage production container build
├── DEPLOY.md                  # Hosting, Razorpay, Docker, and production guide
└── package.json               # Root workspace scripts
```

---

## Prerequisites

- **Node.js 24+**
- **MongoDB Replica Set** (MongoDB Atlas or a local replica set — required for multi-document transactions during checkout, offer reservations, and demo rollover)
- **Razorpay account** (use `rzp_test_` keys for development/demo and live keys for production)

---

## Quick Start

1. **Install dependencies** from the project root:

   ```sh
   npm run setup
   ```

2. **Configure environment variables** (never commit `server/.env`):

   ```powershell
   Copy-Item server/.env.example server/.env
   ```

   Edit `server/.env` with your MongoDB replica-set URI, two independent random 32+ character secrets (`JWT_SECRET`, `QR_HMAC_SECRET`), and Razorpay credentials. For local development:

   ```env
   NODE_ENV=development
   PORT=5080
   APP_URL=http://localhost:5080
   CORS_ORIGINS=http://localhost:5080,http://localhost:5173
   ```

3. **Start the app**:

   - **Development (hot reload):**

     ```sh
     npm run dev
     ```

   - **Production build & start:**

     ```sh
     npm run build
     npm start
     ```

4. **Create gatekeeper staff accounts** (after signing in with your bootstrap admin):

   ```sh
   npm run create-user -- --role staff --email staff@your-college.edu --name "Gate Staff"
   ```

5. *(Optional)* **Seed the 15 sample demo events** into your target database (requires `DEMO_MODE=true` and `rzp_test_` keys; **does not auto-seed offers**):

   ```sh
   npm run seed:demo
   ```

---

## Isolated Demo Mode

Run Passentry completely isolated from your real `server/.env` and MongoDB database using a persistent local `.demo-db/` replica set (offline-capable once the MongoDB binary is cached):

```sh
# Terminal 1 — starts isolated backend + .demo-db on port 5080
npm run dev:demo

# Terminal 2 — starts Vite client proxied to port 5080
npm run dev:demo:client
```

Local demo accounts (isolated `.demo-db` only):

| Role | Email | Password |
|---|---|---|
| Admin | `admin@example.edu` | `DemoPass123!` |
| Gatekeeper | `gate@example.edu` | `DemoPass123!` |
| Student | `student@example.edu` | `DemoPass123!` |

---

## Environment Variables

Copy [server/.env.example](server/.env.example) to `server/.env` and configure:

| Variable | Required | Description |
|---|---|---|
| `NODE_ENV` | Yes | `development` or `production` (`production` requires HTTPS `APP_URL`) |
| `PORT` | Yes | API server port (default `5080`) |
| `APP_URL` | Yes | Public origin URL of the app |
| `CORS_ORIGINS` | Yes | Comma-separated allowed origins |
| `ALLOWED_EMAIL_DOMAIN` | Optional | Legacy domain setting (default `example.edu`); signup and `ADMIN_EMAIL` accept any valid email address |
| `UPLOAD_DIR` | Yes | Directory for uploaded event cover images (default `./uploads`) |
| `MONGODB_URI` | Yes | MongoDB replica-set connection URI including database name |
| `JWT_SECRET` | Yes | Random secret (32+ chars) for session tokens |
| `QR_HMAC_SECRET` | Yes | Independent random secret (32+ chars) for signing QR passes |
| `RAZORPAY_KEY_ID` | Yes | Razorpay key (`rzp_test_...` for dev/demo, `rzp_live_...` for prod) |
| `RAZORPAY_KEY_SECRET` | Yes | Matching Razorpay API secret |
| `RAZORPAY_WEBHOOK_SECRET` | Yes | Separate secret configured for Razorpay webhooks |
| `DEMO_MODE` | Yes | Keep `false` in production. Enables demo seed tooling locally. |
| `DEMO_ROLLOVER` | Optional | Independent refresh of tagged events with test payments. Set `true` on the API host to enable or `false` to disable. |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | Optional | Bootstrap administrator credentials on initial startup |
| `TRUST_PROXY_HOPS` | Optional | Number of reverse proxy hops (e.g., `1`) in production |
| `DEMO_EVENT_IDS` | Optional | Comma-separated IDs to tag existing sample events as `isDemo: true` |
| `HOST` / `DNS_SERVERS` | Optional | Custom bind address or DNS override |

---

## Available Scripts

| Command | Description |
|---|---|
| `npm run setup` | Clean install dependencies for both `server` and `client` (`npm ci`) |
| `npm run dev` | Run backend and Vite dev server together with hot reload |
| `npm run dev:server` | Run backend only with `--watch` |
| `npm run dev:client` | Run Vite frontend dev server only |
| `npm run dev:demo` | Start isolated local demo backend (`.demo-db`, never reads `server/.env`) |
| `npm run dev:demo:client` | Start Vite frontend proxied to the isolated demo backend (`5080`) |
| `npm run seed:demo` | Idempotently seed the 15 demo events (`DEMO_MODE=true` + `rzp_test_` only) |
| `npm run create-user` | CLI helper to create admin/staff/student users |
| `npm run build` | Build the production React PWA bundle into `client/dist/` |
| `npm start` | Build (`prestart`) and start the production server |
| `npm run test` | Run planner unit tests and full E2E API verification suite |
| `npm run verify` | Run E2E API verification against a disposable MongoDB replica set |
| `npm run test:browser` | Run 14 Playwright browser E2E scenarios (requires `PLAYWRIGHT_MODULE` and `BROWSER_PATH`) |

---

## Student Offers & Group Bookings

All discounts are **admin-managed only** through **Admin → Offers & Discounts** — no offers or fallback discounts are auto-seeded or hardcoded.

- **One of each type per paid event**: Each paid event can have at most **one Early Bird** offer and **one Group Squad** offer simultaneously.
- **No same-type duplicates**: Duplicate offers of the same type are blocked regardless of active or inactive status (edit or delete the existing offer instead).
- **Early Bird rules**: Valid only during the first **50%** of an event's registration period (admins may pick an earlier cutoff, never later). Supports an optional **ticket limit** validated against already used/held passes and the combined capacity of selected events.
- **Group Squad rules**: Fixed eligibility of **3 or more students** with a percentage discount and no ticket limit (bounded by event capacity and expiry).
- **Non-stacking checkout**: When both offers apply, checkout automatically applies **only the single offer with the highest savings**.
- **Soft vs. permanent delete**: Unused offers are permanently deleted (freeing the event slot); offers with order/redemption history are soft-deleted/archived so past bookings and payment records stay intact.
- **Holds & cancellations**: Checkout holds seats and offer quota for 10 minutes. Cancelling an event is permanent and requires a reason and confirmation; payment records remain intact for external refund handling.

---

## On-Demand Demo Festival Rollover

With test Razorpay keys, rollover defaults on for `VERCEL_ENV=production` or `DEMO_MODE=true`. An explicit `DEMO_ROLLOVER` value overrides either default. If Vercel only hosts the frontend, set `DEMO_ROLLOVER=true` on the Express API host. Keep `DEMO_MODE=false` and verify the sample records already have `isDemo: true`. Live Razorpay keys never trigger rollover.

The first API GET after the last eligible demo event ends (excluding `/api/health`) advances the festival in a MongoDB transaction. There is no background worker. Production instances can skip repeat checks for up to 15 seconds, bounded by the last event end. API responses are never cached. Use a replica set and verify the cycle-aware order index before enabling rollover.

- Once all eligible demo events expire, they shift forward by whole days (preserving IST timings, event IDs, posters, venues, descriptions, and assigned staff).
- Previous-cycle orders, payments, check-ins, and snapshots remain archived; old QR passes become expired and fresh bookings open under a new `demoCycleId`.
- Drafts, cancelled events, and deleted/archived offers are never reactivated or recreated.
- Only manually marked `isDemo: true` events (or IDs listed once via `DEMO_EVENT_IDS`) participate.

---

## Testing

```sh
# Unit + API E2E tests (uses a disposable MongoDB replica set & mocked payments)
npm run test
```

For the optional **14-scenario Playwright browser E2E suite**, build the client first, install `playwright-core` in a separate temporary directory, and run:

```powershell
npm run build
$env:PLAYWRIGHT_MODULE = "C:\path\to\pw-temp\node_modules\playwright-core\index.mjs"
$env:BROWSER_PATH = "C:\Program Files\Google\Chrome\Application\chrome.exe"
npm run test:browser
```

The browser suite tests authentication, discovery/filtering, planner, mobile offer creation, group bookings/invitations, Early Bird discounted checkout, offline wallet reload, cancellation archive, scan history, gate status CSV export, and camera QR check-in using a simulated video stream.

---

## Deployment

See [DEPLOY.md](DEPLOY.md) for full hosting, HTTPS, Razorpay webhook, email, MongoDB Atlas, and reverse-proxy instructions.

**Docker build & run:**

```sh
docker build -t passentry .
docker run --name passentry --env-file server/.env -e UPLOAD_DIR=/data/uploads -p 5080:5080 -v passentry-posters:/data/uploads passentry
```

---

## Security Notes

- **Never commit** `server/.env`, `.env.*` (except `server/.env.example`), `.demo-db/`, `.demo-local/`, `uploads/`, keys, or certificates — all are excluded by `.gitignore` and `.dockerignore`.
- Uses **Helmet** CSP headers, strict **CORS** origin enforcement, **rate limiting** on auth/scanner/lookup endpoints, **Zod** request validation, **JWT** session versioning for instant revocation on logout-all or account suspension, and **HMAC-SHA256** verification for QR passes and Razorpay payments/webhooks.
