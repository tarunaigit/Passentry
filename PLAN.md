# Passentry — Project Architecture & Implementation Plan

Passentry is a full-stack MERN application for college festival ticketing, Razorpay payments, and HMAC-signed QR gate admission for **Elysium ’26** (**Wavecrest Institute**).

---

## 1. Tech Stack

- **Frontend (`client/`)**:
  - React + Vite (`vite-plugin-pwa` for offline ticket wallet caching)
  - React Router (`BrowserRouter`, lazy-loaded pages, role-guarded routes)
  - Tailwind CSS + custom CSS design layers (`index.css`, `festival.css`, `pages.css`)
  - `@radix-ui/react-select`, `react-toastify`, `qrcode.react`, `jsQR`
  - Fonts: `Anton` (display/headings/buttons), `Space Grotesk Variable` (body/forms/inputs), `Space Mono` (codes/metadata/timestamps)
- **Backend (`server/`)**:
  - Node.js (ESM) + Express (`helmet`, `cors`, `compression`, `cookie-parser`, `express-rate-limit`)
  - MongoDB + Mongoose 8 (replica set required for transactional seat holds & ticket issuance)
  - `jsonwebtoken` (HttpOnly cookie auth), `bcryptjs` (password hashing)
  - `zod` (environment validation), `multer` + `sharp` (event poster uploads), `pdfkit` + `qrcode` (downloadable PDF passes)
  - Razorpay checkout + webhook signature verification
- **Shared (`shared/`)**:
  - `shared/email.mjs` — shared college email domain validation helper

---

## 2. Repository Structure

```text
Passentry/
├── package.json                  # Root workspace scripts (dev, build, start, create-user, verify)
├── Dockerfile                    # Container build & production startup
├── DEPLOY.md                     # Production deployment checklist
├── PLAN.md                       # Project architecture & structure guide
├── scripts/
│   └── dev.js                    # Launches server + Vite client together in development
├── shared/
│   └── email.mjs                 # College email validation shared by client & server
├── client/
│   ├── index.html                # HTML entry, font preloads, PWA manifest link
│   ├── vite.config.js            # Vite + PWA config and /api, /uploads proxy to backend
│   ├── tailwind.config.js        # Design tokens, colors, font families, spacing
│   ├── public/                   # Static assets: /campus-gig.webp, /posters/*, /fonts/*, icons
│   └── src/
│       ├── main.jsx              # App mount & stylesheet load order
│       ├── App.jsx               # Route table, RequireRole guards, offline detection, toasts
│       ├── index.css             # Base styles, Tailwind layers, Select dropdown, Toastify
│       ├── festival.css          # Hero backdrop, translucent navbar, Events discovery UI
│       ├── pages.css             # Inner pages, Schedule, My Tickets, Auth, Admin & Gate UI
│       ├── api/client.js         # Fetch wrapper with credentials & error handling
│       ├── context/
│       │   ├── AuthContext.jsx   # Session state (/api/auth/me, login, register, logout)
│       │   └── ThemeContext.jsx  # Light (default) / Dark theme state persisted in localStorage
│       ├── hooks/useApi.js       # Data fetching hook with loading/error/refetch
│       ├── utils/
│       │   ├── roles.js          # Role home paths, ROLE_NAV links, canAccessPath
│       │   ├── format.js         # INR & IST date/time formatters
│       │   ├── eventStatus.js    # Status badge styling helpers
│       │   ├── festivalDays.js   # Festival day grouping helpers
│       │   ├── pagination.js     # Pagination range builder
│       │   └── checkout.js       # Razorpay checkout integration
│       ├── components/
│       │   ├── Layout.jsx        # Shared header, role nav, profile menu, mobile bottom tabs, footer
│       │   ├── AuthBackdrop.jsx  # Cover layout wrapper for login/signup
│       │   ├── FestivalHeading.jsx
│       │   ├── FestivalClock.jsx # Countdown clock & marquee ticker
│       │   ├── FestivalSelect.jsx# Radix UI accessible select wrapper
│       │   ├── EventPoster.jsx   # Poster image renderer with fallbacks
│       │   ├── EventSlideshow.jsx# Featured event spotlight ticket carousel
│       │   ├── PortalIcon.jsx
│       │   └── AdminEventActions.jsx
│       └── pages/
│           ├── EventsDiscoveryPage.jsx  # Hero, featured spotlight, sidebar filters, search/sort grid
│           ├── EventDetailPage.jsx      # Event details, seat availability, free claim / Razorpay checkout
│           ├── SchedulePage.jsx         # Day-by-day festival schedule
│           ├── MyTicketsPage.jsx        # Student QR ticket wallet (offline-capable + PDF download)
│           ├── HelpPage.jsx             # Expandable FAQ ledger & support desk
│           ├── PrivacyTermsPage.jsx     # Privacy note, data collected, terms, TOC sidebar
│           ├── AuthPage.jsx             # Login & Sign-up tabs with college email domain hint
│           ├── AdminDashboardPage.jsx   # Analytics metrics, revenue/orders, CSV export
│           ├── AdminEventsPage.jsx      # Event management card grid + live search
│           ├── AdminAttendeesPage.jsx   # Attendee roster, status filters, search, CSV export
│           ├── CreateEditEventPage.jsx  # Create/edit event form, poster upload, staff assignment
│           ├── GateScannerPage.jsx      # Camera QR scanner (jsQR) & manual ticket code check-in
│           ├── ScanHistoryPage.jsx      # Scan logs (gate staff & admin read-only check-ins)
│           ├── GateStatusPage.jsx       # Live arrival counts & last-scan status per gate
│           ├── OfflineErrorPage.jsx
│           └── NotFoundPage.jsx
└── server/
    ├── .env                      # Local/deployment environment variables
    ├── package.json              # Server dependencies & dev/start scripts
    ├── start.js                  # Env validation entrypoint before booting Express
    ├── verify.mjs                # Automated verification runner
    ├── scripts/
    │   └── create-user.js        # CLI to provision admin or staff accounts
    ├── assets/fonts/             # Space Mono TTFs for PDFKit ticket generation
    ├── uploads/                  # Uploaded event poster images (served at /uploads)
    └── src/
        ├── app.js                # Express app, security middleware, routes, static client serving
        ├── index.js              # DB connect, model init, admin bootstrap, hold expiry, HTTP listen
        ├── config/
        │   ├── env.js            # Zod schema for all required/optional env vars
        │   ├── db.js             # Mongoose connection & DNS setup
        │   └── users.js          # provisionUser & bootstrapAdmin
        ├── middleware/
        │   ├── auth.js           # JWT cookie signing, requireAuth, optionalAuth, requireRole
        │   └── http.js           # Helmet, CORS, rate limiting, error handler
        ├── models/
        │   ├── User.js           # Student/staff/admin accounts, role, tokenVersion
        │   ├── Event.js          # Title, category, venue, gate, startsAt, capacity, bookedCount, price
        │   ├── Order.js          # Razorpay order & 10-minute seat hold tracking
        │   ├── Ticket.js         # Issued passes, ticketCode, HMAC-signed qrPayload, status
        │   └── ScanLog.js        # Gate scan audit records (valid, already_used, wrong_event, invalid)
        ├── routes/
        │   ├── auth.js           # /api/auth (register, login, logout, logout-all, me)
        │   ├── events.js         # /api/events (public discovery, detail, admin CRUD + poster upload)
        │   ├── orders.js         # /api/orders (create hold/order, verify payment, expireHolds)
        │   ├── tickets.js        # /api/tickets (/my, /:id/pdf)
        │   ├── admin.js          # /api/admin (analytics, attendees, CSV export, staff list)
        │   ├── scanner.js        # /api/scanner (verify QR/code, history, gate status)
        │   └── webhook.js        # /api/payments/webhook (raw body Razorpay webhook)
        ├── services/
        │   ├── attendees.js      # Attendee roster query & CSV export logic
        │   └── payments.js       # Order creation, payment verification, refunds
        └── utils/
            ├── crypto.js         # HMAC-SHA256 QR payload signing & verification
            ├── razorpay.js       # Razorpay API client & signature helpers
            └── time.js           # IST date/time helpers
```

---

## 3. Roles, Routes & Navigation

| Role      | Home Route | Accessible Pages                                                                                                                                                                                                    |
| :-------- | :--------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `guest`   | `/`        | Events (`/`), Event Detail (`/events/:id`), Schedule (`/schedule`), Help (`/help`), Auth (`/login`, `/signup`), Legal (`/legal`)                                                                                    |
| `student` | `/`        | All guest pages + My Tickets (`/tickets`)                                                                                                                                                                           |
| `staff`   | `/scanner` | Gate Scanner (`/scanner`), Scan History (`/scanner/history`), Gate Status (`/scanner/status`)                                                                                                                       |
| `admin`   | `/admin`   | Dashboard (`/admin`), Manage Events (`/admin/events`), New/Edit Event (`/admin/events/new`, `/admin/events/:id/edit`), Attendees (`/admin/attendees`, `/admin/events/:id/attendees`), Check-ins (`/admin/checkins`) |

---

## 4. UI & Design System

- **Theme & Colors**:
  - **Light Mode (default)**: Cream card stock (`#faf5eb`), warm paper (`#f5ecdc`), cobalt (`#0834b0`), orange (`#ff601b`), midnight ink (`#101014`).
  - **Dark Mode**: Deep navy stock (`#1c2237`), dark paper (`#111629`), `#7181b2` panel borders, `#060913` shadows.
- **Typography**:
  - `Anton, Impact, sans-serif` (weight `400`) for display titles, card headings, and uppercase buttons.
  - `"Space Grotesk Variable", sans-serif` for body copy, form inputs, labels, dropdown options, alerts, and toast notifications.
  - `"Space Mono", monospace` for ticket codes, dates/times, seat counts, and metadata pills.
- **Layout & Surfaces**:
  - Fixed, unstretched `/campus-gig.webp` backdrop (`body::before`, `cover`, `100lvh`) visible across all pages.
  - Translucent deep-blue frosted-glass navbar (`.fest-header`).
  - On the **Events** page (`/`), `.lineup-paper` uses a translucent frosted overlay with a sticky **Filters** sidebar (`Categories`, `Date (IST)`, `Availability`), a search + sort bar, and a responsive event card grid.
  - Inner pages (Schedule, My Tickets, Help, Admin, Gate Staff) render cards directly over the background artwork with consistent `2px` borders, hard offset shadows, and cobalt left-accent row hover states.

---

## 5. Core Application Flows

1. **Authentication**:
   - Students sign up or log in with an email matching `ALLOWED_EMAIL_DOMAIN` (JWT stored in an HttpOnly `passentry_token` cookie; `tokenVersion` supports `/api/auth/logout-all`).
   - Admin accounts can be bootstrapped via `ADMIN_EMAIL` / `ADMIN_PASSWORD` in `server/.env`.
   - Staff accounts are provisioned via `npm run create-user`.
2. **Ticketing & Seat Holds**:
   - Free events issue a signed `Ticket` immediately.
   - Paid events create a 10-minute transactional seat hold (`Order`) and open Razorpay Checkout; verification happens via both client callback (`/api/orders/verify`) and Razorpay webhook (`/api/payments/webhook`), with periodic cleanup (`expireHolds`).
3. **QR Admission & Offline Wallet**:
   - Each ticket carries an HMAC-SHA256 signed `qrPayload`.
   - `MyTicketsPage` caches passes in `localStorage` and via the PWA service worker for offline access, and supports downloadable PDF tickets (`/api/tickets/:id/pdf`).
   - Gate staff scan QR codes using the device camera (`jsQR`) or enter ticket codes manually at `/scanner`; each scan is logged in `ScanLog`.

---

## 6. Local Development & Commands

### Prerequisites

- Node.js (v20+ recommended)
- A MongoDB **replica set** connection string in `server/.env` (transactions require a replica set)

### Environment (`server/.env`)

Required variables validated by `server/src/config/env.js`:

- `NODE_ENV`, `PORT` (e.g. `5081`)
- `MONGODB_URI` (e.g. `<replica-set URI>`)
- `JWT_SECRET`, `QR_HMAC_SECRET` (independent, 32+ characters each)
- `APP_URL`, `CORS_ORIGINS` (e.g. `http://localhost:5173`)
- `RAZORPAY_KEY_ID` (`rzp_test_...` or `rzp_live_...`), `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`
- `ALLOWED_EMAIL_DOMAIN`, `UPLOAD_DIR` (`./uploads`), `SCAN_WINDOW_HOURS`

### Scripts (from repository root)

- `npm run setup` — install dependencies in both `server/` and `client/`
- `npm run dev` — start backend API and Vite dev server (`http://localhost:5173`)
- `npm run dev:server` / `npm run dev:client` — run backend or frontend individually
- `npm run build` — build production client bundle into `client/dist/`
- `npm start` — run production server (serves `client/dist/` if built)
- `npm run create-user -- --role staff --email staff@gmail.com --name "Gate Staff"` — provision an admin or staff account
- `npm run verify` — run server verification suite (`server/verify.mjs`)
