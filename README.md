# EazyPrint | Smart Print & Xerox Online Nearby

**Live Demo:** [EazyPrint | Smart Print & Xerox Online Nearby](https://eazyprint.vercel.app/welcome)

EazyPrint is a hyperlocal, on-demand print and Xerox marketplace built for campuses and office hubs. Customers discover nearby print shops on an interactive map, upload PDF/DOCX/image files with automated page counting and itemized pricing, pay online via Razorpay, and pick up prints using a cryptographic 4-digit OTP or QR code. Shopkeepers manage orders from a real-time terminal with audio alerts, rate-card management, and payout tracking.

---

## Features

- **Geospatial Shop Discovery:** PostGIS spatial radius queries (`nearby_shops`) + interactive **Leaflet** OpenStreetMap view with distance, live shop presence, and operating hours.
- **Automated Document Analysis & Pricing:** Client & server-side PDF page counting using **`pdf-lib`**, magic-byte file validation, custom page-range calculation, and server-side rate-card snapshots.
- **Payments & Split Transfers:** **Razorpay** order creation, mandatory HMAC-SHA256 signature & webhook verification, and on-hold shop transfer tracking.
- **Cryptographic Pickup Handover:** Deterministic HMAC-SHA256 4-digit pickup OTPs + QR codes (`qrcode`) with 5-attempt lockout protection.
- **Real-Time Shop Terminal:** **Supabase Realtime** (`postgres_changes`), Web Audio API alert chimes, 10-minute auto-reject timeout handling, and 24-hour file cleanup cron jobs.
- **Resilient Local/Demo Mode:** Built-in seed shops and mock fallbacks when external cloud services are offline, plus signed HTTP-only session cookies (`eazyprint_session`).

---

## Tech Stack

- **Frontend:** Next.js 16 (App Router, Turbopack), React 19, TypeScript, Tailwind CSS v4, Lucide React, Leaflet
- **Backend & Database:** Next.js Route Handlers, PostgreSQL, PostGIS, Supabase Storage & Realtime, Supabase Edge Functions (Deno)
- **Payments & Security:** Razorpay API & Webhooks, `pdf-lib`, Node.js `crypto` (HMAC-SHA256, `timingSafeEqual`)
- **Deployment:** Vercel

---

## Getting Started

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment variables:**
   Copy `.env.example` to `.env.local` and set your PostgreSQL `DATABASE_URL`, Supabase URL/Anon key, and Razorpay keys (or run directly in local demo mode).

3. **Run the development server:**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000) in your browser.

4. **Run checks:**
   ```bash
   npm test
   ```
