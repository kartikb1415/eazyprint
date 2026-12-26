# EazyPrint | Smart Print & Xerox Online Nearby

**Live Demo:** [EazyPrint | Smart Print & Xerox Online Nearby](https://eazyprint.vercel.app/welcome)

**EazyPrint** is a hyperlocal, on-demand print and Xerox marketplace built for college campuses, tech parks, and neighborhood hubs. Customers discover nearby print shops on an interactive map, upload documents with automated PDF page counting and itemized pricing, pay online via Razorpay, and pick up their prints in seconds using a cryptographic 4-digit OTP or QR code. Shopkeepers receive instant real-time order alerts on a dedicated terminal with audio alarms, order lifecycle controls, custom rate-card management, and split payout tracking.

---

## Table of Contents

- [System Architecture](#system-architecture)
- [End-to-End Workflows](#end-to-end-workflows)
- [Key Features & Security](#key-features--security)
- [Tech Stack](#tech-stack)
- [Key API Endpoints](#key-api-endpoints)
- [Project Structure](#project-structure)
- [Getting Started (Local Setup)](#getting-started-local-setup)
- [Database & Storage Setup](#database--storage-setup)
- [Quick Demo / Testing Guide](#quick-demo--testing-guide)

---

## System Architecture

```mermaid
flowchart TD
    subgraph Client["Frontend (Next.js 16 + React 19 + Tailwind v4)"]
        Customer["Customer Web App (/customer, /order/upload, /order/review)"]
        Shop["Shopkeeper Terminal (/shop/orders, /shop/prices, /shop/payouts)"]
    end

    subgraph API["Next.js Route Handlers & Security Layer"]
        Auth["Signed HTTP-Only Sessions & OTP Auth"]
        Geo["Geospatial Search (PostGIS + Haversine Fallback)"]
        PDF["Server PDF Verification (pdf-lib + Magic Bytes + Upload Token)"]
        Pay["Razorpay Orders, HMAC Verification & Webhooks"]
        Pickup["Cryptographic 4-Digit Pickup OTP & QR"]
        Cron["Cron Jobs (Unpaid Timeouts & 24h File Purge)"]
    end

    subgraph Data["Database, Storage & Realtime"]
        PG[("PostgreSQL + PostGIS (Supavisor Pooler)")]
        Storage["Supabase Storage (Private 'order-files' Bucket)"]
        RT["Supabase Realtime (WebSockets) & FCM Push"]
    end

    Customer -->|Discover shops| Geo
    Customer -->|Upload PDF/DOCX/Images| PDF
    Customer -->|Checkout| Pay
    Geo --> PG
    PDF --> Storage
    Pay --> PG
    PG -->|Order Status Changes| RT
    RT -->|Audio Alarm & Live Queue| Shop
    Shop -->|Verify 4-Digit Code / QR| Pickup
    Pickup --> PG
    Cron --> PG
    Cron --> Storage
```

---

## End-to-End Workflows

### 1. Customer Flow
1. **Sign In & Role Setup:** Authenticate via phone OTP (`/auth/login` → `/auth/verify`) and select **Customer** (`/auth/role`).
2. **Discover Nearby Shops (`/customer`):** Share GPS location or select area presets to view nearby shops on a **Leaflet** map or list view sorted by distance, rating, starting price, and live terminal presence.
3. **Upload & Configure (`/customer/order/upload`):** Upload up to 10 PDF, DOCX, JPG, or PNG files (max 25 MB each). `pdf-lib` inspects page counts, and customers select color mode (B&W / Color), paper size (A4 / A3), sides (Single / Double), copies, custom page ranges, and finishing extras (spiral binding, lamination).
4. **Review & Pay (`/customer/order/review`):** Review the server-calculated itemized breakdown (including a 5% platform fee) and pay via **Razorpay** (or local test simulator).
5. **Track & Pick Up (`/customer/orders`):** Follow live status transitions (`paid` → `accepted` → `printing` → `ready`). Once **Ready**, present the **4-digit pickup OTP / QR code** at the shop counter for instant handover.

### 2. Shopkeeper Flow
1. **Register & Set Rate Card (`/shop/register`, `/shop/prices`):** Pin shop coordinates on the interactive map, configure business hours and GST details, and customize per-page & finishing prices.
2. **Manage Live Order Queue (`/shop/orders`):** Receive instant new-order alerts with synthesized Web Audio alarm chimes, a 10-minute accept countdown timer, and secure file download/preview links.
3. **Verify Pickup & Complete:** Enter the customer's 4-digit pickup code (`PickupVerifyModal`) to mark the order `completed` and release the payout ledger entry.
4. **Track Earnings & KYC (`/shop/dashboard`, `/shop/payouts`):** Monitor revenue, platform fees, net payouts, and Razorpay Route KYC bank details.

---

## Key Features & Security

- **Signed HTTP-Only Sessions (`src/lib/session.ts`):** HMAC-SHA256 signed `eazyprint_session` cookies verified on protected customer, shopkeeper, order, upload, and pickup routes using `crypto.timingSafeEqual`.
- **Server-Side PDF & Magic-Byte Validation:** Inspects file signatures (`%PDF-`, PNG, JPEG, DOCX ZIP) and re-counts PDF pages server-side with `pdf-lib`, issuing signed `uploadToken` payloads so client page counts cannot be tampered with.
- **Mandatory Payment & Webhook Verification:** Enforces constant-time HMAC-SHA256 signature verification on `/api/payments/verify` and `/api/payments/webhook` with replay-safe `webhook_events` tracking.
- **Cryptographic Pickup Handover:** Derives deterministic 4-digit pickup codes via HMAC-SHA256 (`PICKUP_SALT`), stores only SHA-256 hashes in PostgreSQL, and enforces a **5-attempt limit with a 10-minute lockout**.
- **Privacy & Lifecycle Automation:** Scheduled cron endpoints (`/api/cron/timeout` and `/api/cron/cleanup`, protected via `CRON_SECRET`) cancel unpaid orders after 30 minutes, auto-refund unaccepted paid orders after 10 minutes, close inactive shops (>15 min heartbeat), and purge uploaded files after 24 hours.
- **Resilient Offline / Demo Mode:** Automatically falls back to pre-seeded Bangalore shops (`SEED_SHOPS`), test OTP `123456`, and local temporary file previews if external cloud services are offline.

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | Next.js 16 (App Router, Turbopack, Partial Prerendering), React 19, TypeScript, Tailwind CSS v4, Lucide React |
| **Maps & Media** | Leaflet, OpenStreetMap tiles, `qrcode`, Web Audio API (`AudioContext`) |
| **Document Engine** | `pdf-lib` (client & server PDF parsing), Gotenberg / Cloudmersive support (Edge Function DOCX conversion) |
| **Backend & Database** | Next.js Route Handlers, PostgreSQL (`pg`), PostGIS (`GEOGRAPHY`, `GIST` index), Supabase Edge Functions (Deno) |
| **Realtime & Storage** | Supabase Realtime (`postgres_changes`), Supabase Storage (`order-files` private bucket), Firebase Cloud Messaging (FCM) & Expo config |
| **Payments & Hosting** | Razorpay Orders, Route Transfers & Webhooks, Vercel |

---

## Key API Endpoints

| Endpoint | Method(s) | Purpose |
| :--- | :--- | :--- |
| `/api/auth/send-otp`, `/api/auth/verify-otp`, `/api/auth/logout`, `/api/auth/profile` | `GET`, `POST` | Phone OTP authentication, signed session cookie issuance, and profile updates |
| `/api/shops/nearby` | `GET` | PostGIS spatial radius query (`nearby_shops`) with Haversine fallback |
| `/api/shops/owner`, `/api/shops/prices`, `/api/shops/orders`, `/api/shops/payout`, `/api/shops/heartbeat` | `GET`, `POST`, `PATCH` | Shop registration, open/closed status, rate card, order queue, KYC payouts, presence |
| `/api/upload`, `/api/upload/file` | `GET`, `POST` | Magic-byte validation, server PDF page counting, signed upload tokens & file serving |
| `/api/orders/calculate`, `/api/orders/create`, `/api/orders` | `GET`, `POST`, `PATCH` | Server-side itemized price calculation, order creation, listing & cancellation |
| `/api/payments/create`, `/api/payments/verify`, `/api/payments/webhook` | `POST` | Razorpay order creation, HMAC signature verification, and async webhooks |
| `/api/pickup/code`, `/api/pickup/verify` | `GET`, `POST` | 4-digit pickup OTP / QR generation and 5-attempt locked verification |
| `/api/cron/timeout`, `/api/cron/cleanup` | `GET` | Order timeout/auto-refunds and 24-hour file cleanup (protected by `CRON_SECRET`) |

---

## Project Structure

```text
Eazyprint/
├── src/
│   ├── app/
│   │   ├── api/                 # Serverless Next.js API Route Handlers
│   │   ├── auth/                # Login, OTP verify, role & profile screens
│   │   ├── customer/            # Nearby shops, upload, review, active orders
│   │   ├── shop/                # Shop registration, orders terminal, prices, payouts
│   │   ├── welcome/             # Onboarding & 1-click quick login screen
│   │   ├── layout.tsx & page.tsx
│   ├── components/              # ShopCard, InteractiveMapView, PickupQrModal, etc.
│   ├── context/AuthContext.tsx  # Client auth state & session synchronization
│   └── lib/                     # db, session, shopsService, fileProcessing, audioAlert, supabase
├── supabase/
│   ├── schema.sql               # Core profiles & auth schema
│   ├── phase2_shops_schema.sql  # PostGIS shops, prices & nearby_shops RPC
│   ├── phase3_orders_schema.sql # Orders, files, extras & calculate_order_price RPC
│   ├── phase4_payments_schema.sql
│   ├── phase5_realtime_schema.sql
│   ├── seed_shops.sql           # Sample Bangalore Xerox shops
│   └── functions/               # Optional Supabase Deno Edge Functions
├── .env.example                 # Environment variables template (no secrets)
├── vercel.json                  # Vercel Cron configuration
└── package.json
```

---

## Getting Started (Local Setup)

1. **Clone the repository:**
   ```bash
   git clone https://github.com/kartikb1415/eazyprint.git
   cd eazyprint
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Configure environment variables:**
   Copy `.env.example` to `.env.local` and fill in your credentials (or keep defaults to run in local demo mode):
   ```bash
   cp .env.example .env.local
   ```

4. **Start the development server:**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000) in your browser.

5. **Run typecheck & lint checks:**
   ```bash
   npm test
   ```

---

## Database & Storage Setup

To run against a live **Supabase / PostgreSQL** project:
1. Open the **SQL Editor** in your Supabase Dashboard and execute the migration scripts in order:
   1. `supabase/schema.sql`
   2. `supabase/phase2_shops_schema.sql`
   3. `supabase/phase3_orders_schema.sql`
   4. `supabase/phase4_payments_schema.sql`
   5. `supabase/phase5_realtime_schema.sql`
   6. `supabase/seed_shops.sql` *(optional sample shops)*
2. Create a private Storage bucket named `order-files` in **Supabase Storage**.
3. Set `DATABASE_URL` (use the Supavisor pooler URL for IPv4 compatibility), `NEXT_PUBLIC_SUPABASE_URL`, and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in `.env.local` and your Vercel project settings.

---

## Quick Demo / Testing Guide

- Visit **[https://eazyprint.vercel.app/welcome](https://eazyprint.vercel.app/welcome)** (or `http://localhost:3000/welcome`).
- Use the **1-Click Quick Login** buttons for **Customer** or **Shopkeeper**, or sign in on `/auth/login` with any phone number and test OTP **`123456`**.
- Browse the seeded Koramangala / Bangalore shops, upload any PDF to test automatic page counting, place a test order, and switch to the Shopkeeper terminal (`/shop/orders`) to accept, print, and verify the 4-digit pickup code.
