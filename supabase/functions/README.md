# Supabase Edge Functions for EazyPrint (Phase 3 & Phase 4)

### Phase 3 Functions

#### 1. `calculate-order-price`
Computes the order total, file lines, extras, 5% platform fee, and price snapshot server-side via the database RPC function `calculate_order_price`.
```bash
supabase functions deploy calculate-order-price --no-verify-jwt
```

#### 2. `convert-docx`
Converts uploaded DOCX documents to PDF and calculates accurate page counts. Supports Gotenberg (Docker/Railway/Render) and Cloudmersive API.
```bash
supabase secrets set CLOUDMERSIVE_API_KEY=your_key_here
# or
supabase secrets set GOTENBERG_URL=https://your-gotenberg.up.railway.app

supabase functions deploy convert-docx --no-verify-jwt
```

---

### Phase 4 Functions (Payments, Refunds, Razorpay Route & KYC)

#### 3. `create-payment`
Generates Razorpay order IDs with notes, ensures shop is open and approved, and saves initial payment intent into `public.payments`.
```bash
supabase secrets set RAZORPAY_KEY_ID=rzp_live_...
supabase secrets set RAZORPAY_KEY_SECRET=...

supabase functions deploy create-payment --no-verify-jwt
```

#### 4. `create-linked-account`
Enables shop onboarding for Razorpay Route marketplace split. Validates PAN & IFSC, linking the shopkeeper's bank account to activate KYC.
```bash
supabase functions deploy create-linked-account --no-verify-jwt
```

#### 5. `razorpay-webhook`
Handles asynchronous webhook events (`payment.captured`, `payment.failed`, `refund.processed`). Validates HMAC-SHA256 signature and provides idempotent replay protection via `public.webhook_events`.
```bash
supabase secrets set RAZORPAY_WEBHOOK_SECRET=your_webhook_secret

supabase functions deploy razorpay-webhook --no-verify-jwt
```

#### 6. `timeout-job`
Scheduled cron edge function that:
- Auto-cancels orders remaining in `pending_payment` after 30 minutes.
- Auto-rejects and issues refunds for paid orders unaccepted by the shop after 10 minutes.
```bash
supabase functions deploy timeout-job --no-verify-jwt
```

#### 7. `update-order-status`
Executes safe order state transitions via PostgreSQL stored procedure `transition_order_status()`, automatically managing Razorpay Route transfer releases upon pickup completion or reversals upon order rejection.
```bash
supabase functions deploy update-order-status --no-verify-jwt
```

---

### Phase 5 Functions (Real-time, Push, Pickup & 24h File Cleanup)

#### 8. `send-push`
Sends high-priority FCM push notifications to user/shop registered device tokens and creates an in-app notification record. Document titles and sensitive content are excluded from push payloads for privacy.
```bash
npx supabase secrets set FCM_SERVER_KEY=your_firebase_server_key

npx supabase functions deploy send-push --no-verify-jwt
```

#### 9. `verify-pickup`
Performs server-side cryptographic SHA-256 verification of the customer's 4-digit pickup code or scanned QR payload. Enforces a 5-attempt limit and a 10-minute security lock. Upon success, marks the order completed and triggers the Razorpay Route transfer release.
```bash
npx supabase functions deploy verify-pickup --no-verify-jwt
```

#### 10. `cleanup-files`
Automated scheduled purge function (invoked hourly via cron):
- Deletes storage files and clears `file_path` for completed, cancelled, or rejected orders older than 24 hours (DPDP compliance).
- Automatically marks shops closed if inactive with no heartbeat for >15 minutes.
```bash
npx supabase functions deploy cleanup-files --no-verify-jwt
```

---

### Edge Functions Deployment Guide

#### 1. Link Your Supabase Project (One-time)
Find your Project Ref in your Supabase Dashboard URL (`https://supabase.com/dashboard/project/<PROJECT_REF>`).
```bash
# Log in to your Supabase CLI account
npx supabase login

# Link this directory to your remote Supabase project
npx supabase link --project-ref <PROJECT_REF>
```

#### 2. Configure Environment Secrets
Set your API keys and configuration secrets across the remote edge runtime:
```bash
npx supabase secrets set \
  RAZORPAY_KEY_ID=rzp_live_your_key_id \
  RAZORPAY_KEY_SECRET=your_razorpay_secret \
  RAZORPAY_WEBHOOK_SECRET=your_webhook_secret \
  FCM_SERVER_KEY=your_firebase_server_key \
  PICKUP_SALT=your_pickup_salt_here
```

#### 3. Deploy All Phase 5 Functions
Deploy each function directly to Supabase Edge Runtime:
```bash
npx supabase functions deploy send-push --no-verify-jwt
npx supabase functions deploy verify-pickup --no-verify-jwt
npx supabase functions deploy cleanup-files --no-verify-jwt
```

---

### Local Development / Server Fallbacks:
All Phase 3, Phase 4, and Phase 5 edge function operations have built-in matching Next.js API routes (`/api/pickup/verify`, `/api/pickup/code`, `/api/notifications`, `/api/reviews`, `/api/cron/cleanup`, `/api/shops/heartbeat`, `/api/orders/audit`, `/api/payments/create`, `/api/payments/verify`, `/api/payments/webhook`, `/api/cron/timeout`) executing directly against PostgreSQL for seamless local development without requiring external Deno CLI or edge runtime deployment.


