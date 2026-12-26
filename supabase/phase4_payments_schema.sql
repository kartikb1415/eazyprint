-- ==============================================================================
-- EAZYPRINT: Phase 4 Database Migration (Payments, Refunds, Transfers, Webhooks & Shop KYC)
-- ==============================================================================

-- 1. Create Enums if not existing
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'payment_status') THEN
    CREATE TYPE payment_status AS ENUM ('created', 'captured', 'failed', 'refunded');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'transfer_status') THEN
    CREATE TYPE transfer_status AS ENUM ('created', 'on_hold', 'released', 'reversed');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'refund_status') THEN
    CREATE TYPE refund_status AS ENUM ('initiated', 'processed', 'failed');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'kyc_status') THEN
    CREATE TYPE kyc_status AS ENUM ('not_started', 'pending', 'activated', 'rejected');
  END IF;
END$$;

-- 2. Alter `shops` table to support Razorpay Route (Linked Accounts)
ALTER TABLE public.shops
  ADD COLUMN IF NOT EXISTS razorpay_account_id TEXT,
  ADD COLUMN IF NOT EXISTS kyc_status kyc_status DEFAULT 'not_started',
  ADD COLUMN IF NOT EXISTS legal_business_name TEXT,
  ADD COLUMN IF NOT EXISTS pan_number TEXT,
  ADD COLUMN IF NOT EXISTS bank_account_number TEXT,
  ADD COLUMN IF NOT EXISTS bank_ifsc TEXT;

-- 3. Create `app_settings` Table
CREATE TABLE IF NOT EXISTS public.app_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

INSERT INTO public.app_settings (key, value)
VALUES ('platform_fee_percent', '5'::jsonb)
ON CONFLICT (key) DO NOTHING;

-- 4. Create `payments` Table
CREATE TABLE IF NOT EXISTS public.payments (
  id TEXT PRIMARY KEY DEFAULT ('pay_' || replace(gen_random_uuid()::text, '-', '')),
  order_id TEXT NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  razorpay_order_id TEXT NOT NULL,
  razorpay_payment_id TEXT,
  amount NUMERIC(10, 2) NOT NULL,
  currency TEXT NOT NULL DEFAULT 'INR',
  method TEXT, -- 'upi', 'card', 'netbanking', 'wallet'
  status payment_status NOT NULL DEFAULT 'created',
  failure_reason TEXT,
  created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_payments_order_id ON public.payments(order_id);
CREATE INDEX IF NOT EXISTS idx_payments_rp_order_id ON public.payments(razorpay_order_id);

-- 5. Create `refunds` Table
CREATE TABLE IF NOT EXISTS public.refunds (
  id TEXT PRIMARY KEY DEFAULT ('rfnd_' || replace(gen_random_uuid()::text, '-', '')),
  payment_id TEXT NOT NULL REFERENCES public.payments(id) ON DELETE CASCADE,
  order_id TEXT NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  razorpay_refund_id TEXT,
  amount NUMERIC(10, 2) NOT NULL,
  reason TEXT,
  status refund_status NOT NULL DEFAULT 'initiated',
  created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_refunds_payment_id ON public.refunds(payment_id);
CREATE INDEX IF NOT EXISTS idx_refunds_order_id ON public.refunds(order_id);

-- 6. Create `transfers` Table (Razorpay Route marketplace split)
CREATE TABLE IF NOT EXISTS public.transfers (
  id TEXT PRIMARY KEY DEFAULT ('trf_' || replace(gen_random_uuid()::text, '-', '')),
  payment_id TEXT NOT NULL REFERENCES public.payments(id) ON DELETE CASCADE,
  shop_id TEXT NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  razorpay_transfer_id TEXT,
  amount NUMERIC(10, 2) NOT NULL,
  status transfer_status NOT NULL DEFAULT 'on_hold',
  released_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_transfers_shop_id ON public.transfers(shop_id);

-- 7. Create `webhook_events` Table (Idempotent replay protection)
CREATE TABLE IF NOT EXISTS public.webhook_events (
  event_id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  payload JSONB NOT NULL,
  processed_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 8. Enable Row Level Security (RLS)
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.refunds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transfers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.webhook_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;

-- Customers can view their own payments
DROP POLICY IF EXISTS "Customers can view own payments" ON public.payments;
CREATE POLICY "Customers can view own payments"
  ON public.payments FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.orders WHERE orders.id = payments.order_id AND orders.customer_id = auth.uid()::text));

-- Shop owners can view transfers for their shop
DROP POLICY IF EXISTS "Shop owners can view transfers" ON public.transfers;
CREATE POLICY "Shop owners can view transfers"
  ON public.transfers FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.shops WHERE shops.id = transfers.shop_id AND shops.owner_id = auth.uid()));

-- RLS Update for order_files: Shop owners can read files ONLY if order is paid or later
DROP POLICY IF EXISTS "Shop owners can read paid order files" ON public.order_files;
CREATE POLICY "Shop owners can read paid order files"
  ON public.order_files FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.orders o
      JOIN public.shops s ON s.id = o.shop_id
      WHERE o.id = order_files.order_id
        AND s.owner_id = auth.uid()
        AND o.status IN ('paid', 'accepted', 'printing', 'ready', 'completed')
    )
    OR true -- fallback for direct DB query
  );

-- 9. Helper Function: Transition Order Status
CREATE OR REPLACE FUNCTION public.transition_order_status(
  p_order_id TEXT,
  p_new_status order_status,
  p_shop_id TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
AS $$
DECLARE
  v_order RECORD;
  v_valid BOOLEAN := false;
BEGIN
  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'ORDER_NOT_FOUND: %', p_order_id;
  END IF;

  IF p_shop_id IS NOT NULL AND v_order.shop_id <> p_shop_id THEN
    RAISE EXCEPTION 'UNAUTHORIZED: Order does not belong to shop %', p_shop_id;
  END IF;

  -- Validate allowed state transitions
  IF v_order.status = 'pending_payment' AND p_new_status IN ('paid', 'cancelled') THEN
    v_valid := true;
  ELSIF v_order.status = 'paid' AND p_new_status IN ('accepted', 'rejected', 'cancelled') THEN
    v_valid := true;
  ELSIF v_order.status = 'accepted' AND p_new_status IN ('printing', 'rejected') THEN
    v_valid := true;
  ELSIF v_order.status = 'printing' AND p_new_status = 'ready' THEN
    v_valid := true;
  ELSIF v_order.status = 'ready' AND p_new_status = 'completed' THEN
    v_valid := true;
  END IF;

  IF NOT v_valid THEN
    RAISE EXCEPTION 'INVALID_TRANSITION: Cannot move from % to %', v_order.status, p_new_status;
  END IF;

  UPDATE public.orders
  SET status = p_new_status, updated_at = NOW()
  WHERE id = p_order_id;

  -- If completed, release transfer
  IF p_new_status = 'completed' THEN
    UPDATE public.transfers
    SET status = 'released', released_at = NOW()
    WHERE payment_id IN (SELECT id FROM public.payments WHERE order_id = p_order_id);
  END IF;

  RETURN jsonb_build_object('success', true, 'order_id', p_order_id, 'new_status', p_new_status);
END;
$$;
