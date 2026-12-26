-- ==============================================================================
-- EAZYPRINT: Phase 5 Database Migration (Real-time, Presence, Auditing, Reviews & Pickup OTP)
-- ==============================================================================

-- 1. Create `notifications` Table
CREATE TABLE IF NOT EXISTS public.notifications (
  id TEXT PRIMARY KEY DEFAULT ('notif_' || replace(gen_random_uuid()::text, '-', '')),
  user_id TEXT NOT NULL,
  order_id TEXT REFERENCES public.orders(id) ON DELETE SET NULL,
  type TEXT NOT NULL DEFAULT 'order_status', -- 'order_new', 'order_status', 'order_timeout', 'refund', 'system'
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON public.notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_notifications_order_id ON public.notifications(order_id);
CREATE INDEX IF NOT EXISTS idx_notifications_created_at ON public.notifications(created_at DESC);

-- 2. Create `device_tokens` Table (FCM Device Registry)
CREATE TABLE IF NOT EXISTS public.device_tokens (
  user_id TEXT NOT NULL,
  fcm_token TEXT NOT NULL,
  platform TEXT NOT NULL DEFAULT 'android', -- 'android', 'ios', 'web'
  updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  PRIMARY KEY (user_id, fcm_token)
);

CREATE INDEX IF NOT EXISTS idx_device_tokens_user_id ON public.device_tokens(user_id);

-- 3. Create `order_access_logs` Table (Audit Logging for File Access/Download/Print)
CREATE TABLE IF NOT EXISTS public.order_access_logs (
  id TEXT PRIMARY KEY DEFAULT ('audit_' || replace(gen_random_uuid()::text, '-', '')),
  order_id TEXT NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  actor_id TEXT NOT NULL,
  actor_role TEXT NOT NULL DEFAULT 'shop_owner', -- 'shop_owner', 'customer', 'system'
  action TEXT NOT NULL, -- 'view', 'download', 'print'
  file_id TEXT,
  ip_address TEXT,
  created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_access_logs_order_id ON public.order_access_logs(order_id);

-- 4. Create `reviews` Table
CREATE TABLE IF NOT EXISTS public.reviews (
  id TEXT PRIMARY KEY DEFAULT ('rev_' || replace(gen_random_uuid()::text, '-', '')),
  order_id TEXT UNIQUE NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  customer_id TEXT NOT NULL,
  shop_id TEXT NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  rating INT NOT NULL CHECK (rating >= 1 AND rating <= 5),
  comment TEXT,
  created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_reviews_shop_id ON public.reviews(shop_id);

-- 5. Alter `orders` Table with Phase 5 Pickup & Expiry Columns
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS pickup_otp_hash TEXT,
  ADD COLUMN IF NOT EXISTS pickup_otp_attempts INT DEFAULT 0,
  ADD COLUMN IF NOT EXISTS pickup_locked_until TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS ready_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS files_deleted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS estimated_ready_at TIMESTAMPTZ;

-- 6. Alter `shops` Table with Heartbeat Presence and Dynamic Ratings
ALTER TABLE public.shops
  ADD COLUMN IF NOT EXISTS last_seen_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()),
  ADD COLUMN IF NOT EXISTS avg_rating NUMERIC(3, 2) DEFAULT 4.5,
  ADD COLUMN IF NOT EXISTS rating_count INT DEFAULT 0;

-- 7. Trigger to Update Shop Rating on New Review
CREATE OR REPLACE FUNCTION public.handle_review_stats()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  UPDATE public.shops
  SET avg_rating = COALESCE((
        SELECT ROUND(AVG(rating)::numeric, 2) 
        FROM public.reviews 
        WHERE shop_id = NEW.shop_id
      ), 4.5),
      rating_count = (
        SELECT COUNT(*) 
        FROM public.reviews 
        WHERE shop_id = NEW.shop_id
      )
  WHERE id = NEW.shop_id;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_review_stats ON public.reviews;
CREATE TRIGGER trg_review_stats
  AFTER INSERT OR UPDATE OR DELETE ON public.reviews
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_review_stats();

-- 8. Stored Procedure: Verify Pickup OTP (Server-Side Secure Verification)
CREATE OR REPLACE FUNCTION public.verify_pickup_otp(
  p_order_id TEXT,
  p_otp TEXT,
  p_shop_id TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
AS $$
DECLARE
  v_order RECORD;
  v_computed_hash TEXT;
  v_max_attempts INT := 5;
BEGIN
  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'ORDER_NOT_FOUND');
  END IF;

  IF v_order.shop_id <> p_shop_id THEN
    RETURN jsonb_build_object('success', false, 'error', 'UNAUTHORIZED_SHOP');
  END IF;

  IF v_order.status <> 'ready' THEN
    RETURN jsonb_build_object('success', false, 'error', 'ORDER_NOT_READY', 'current_status', v_order.status);
  END IF;

  -- Check lockout
  IF v_order.pickup_locked_until IS NOT NULL AND v_order.pickup_locked_until > NOW() THEN
    RETURN jsonb_build_object(
      'success', false, 
      'error', 'LOCKED_OUT', 
      'message', 'Too many failed attempts. Locked for 10 minutes.',
      'locked_until', v_order.pickup_locked_until
    );
  END IF;

  -- Compute SHA256 of candidate OTP
  v_computed_hash := encode(digest(p_otp, 'sha256'), 'hex');

  -- Verify match
  IF v_order.pickup_otp_hash = v_computed_hash THEN
    -- Success: Mark order completed, record timestamp, reset attempts
    UPDATE public.orders
    SET status = 'completed',
        completed_at = NOW(),
        pickup_otp_attempts = 0,
        pickup_locked_until = NULL,
        updated_at = NOW()
    WHERE id = p_order_id;

    -- Release transfer to shop
    UPDATE public.transfers
    SET status = 'released', released_at = NOW()
    WHERE payment_id IN (SELECT id FROM public.payments WHERE order_id = p_order_id);

    -- Insert completion notification for customer
    INSERT INTO public.notifications (user_id, order_id, type, title, body)
    VALUES (
      v_order.customer_id, 
      p_order_id, 
      'order_status', 
      'Order Picked Up & Completed', 
      'Thank you for using EazyPrint! Please take a moment to rate the print quality.'
    );

    RETURN jsonb_build_object('success', true, 'order_id', p_order_id, 'status', 'completed');
  ELSE
    -- Increment attempts
    UPDATE public.orders
    SET pickup_otp_attempts = COALESCE(pickup_otp_attempts, 0) + 1,
        pickup_locked_until = CASE 
          WHEN COALESCE(pickup_otp_attempts, 0) + 1 >= v_max_attempts THEN NOW() + INTERVAL '10 minutes'
          ELSE NULL 
        END,
        updated_at = NOW()
    WHERE id = p_order_id;

    IF COALESCE(v_order.pickup_otp_attempts, 0) + 1 >= v_max_attempts THEN
      RETURN jsonb_build_object(
        'success', false,
        'error', 'MAX_ATTEMPTS_EXCEEDED',
        'message', 'Wrong pickup OTP entered 5 times. Locked for 10 minutes.'
      );
    ELSE
      RETURN jsonb_build_object(
        'success', false,
        'error', 'INVALID_OTP',
        'attempts_left', v_max_attempts - (COALESCE(v_order.pickup_otp_attempts, 0) + 1)
      );
    END IF;
  END IF;
END;
$$;

-- 9. Stored Procedure: Auto-Clean Expired Order Files (Privacy Compliance)
CREATE OR REPLACE FUNCTION public.cleanup_expired_order_files()
RETURNS JSONB
LANGUAGE plpgsql
AS $$
DECLARE
  v_cleaned_count INT := 0;
BEGIN
  -- Mark files deleted for orders Completed/Cancelled/Rejected > 24 hours ago
  -- or pending_payment > 24 hours ago
  WITH expired_orders AS (
    SELECT id FROM public.orders
    WHERE files_deleted_at IS NULL
      AND (
        (status IN ('completed', 'cancelled', 'rejected') AND updated_at < NOW() - INTERVAL '24 hours')
        OR (status = 'pending_payment' AND created_at < NOW() - INTERVAL '24 hours')
      )
  ),
  updated_files AS (
    UPDATE public.order_files
    SET file_path = ''
    WHERE order_id IN (SELECT id FROM expired_orders)
    RETURNING id
  )
  UPDATE public.orders
  SET files_deleted_at = NOW()
  WHERE id IN (SELECT id FROM expired_orders);

  GET DIAGNOSTICS v_cleaned_count = ROW_COUNT;

  RETURN jsonb_build_object('success', true, 'orders_cleaned', v_cleaned_count);
END;
$$;

-- 10. Stored Procedure: Auto-Close Inactive Shops (Heartbeat Timeout > 15m)
CREATE OR REPLACE FUNCTION public.auto_close_inactive_shops()
RETURNS JSONB
LANGUAGE plpgsql
AS $$
DECLARE
  v_closed_count INT := 0;
BEGIN
  UPDATE public.shops
  SET is_open = false,
      updated_at = NOW()
  WHERE is_open = true
    AND last_seen_at < NOW() - INTERVAL '15 minutes';

  GET DIAGNOSTICS v_closed_count = ROW_COUNT;
  RETURN jsonb_build_object('success', true, 'shops_closed', v_closed_count);
END;
$$;

-- 11. Stored Procedure & Trigger: Automated In-App Notifications on Order Events
CREATE OR REPLACE FUNCTION public.handle_order_notification_dispatch()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_shop RECORD;
BEGIN
  SELECT name, owner_id INTO v_shop FROM public.shops WHERE id = NEW.shop_id;

  -- 1. Order Paid -> Notify Shop Owner
  IF NEW.status = 'paid' AND (OLD.status IS NULL OR OLD.status <> 'paid') THEN
    INSERT INTO public.notifications (user_id, order_id, type, title, body)
    VALUES (
      v_shop.owner_id::text,
      NEW.id,
      'order_new',
      '🚨 New Paid Print Order!',
      'Order #' || NEW.id || ' for ₹' || NEW.total || ' has arrived. Accept within 10 minutes.'
    );
  END IF;

  -- 2. Order Accepted -> Notify Customer
  IF NEW.status = 'accepted' AND (OLD.status IS NULL OR OLD.status <> 'accepted') THEN
    INSERT INTO public.notifications (user_id, order_id, type, title, body)
    VALUES (
      NEW.customer_id,
      NEW.id,
      'order_status',
      'Print Order Accepted',
      'Your print order has been accepted by ' || COALESCE(v_shop.name, 'the shop') || '.'
    );
  END IF;

  -- 3. Order Ready -> Notify Customer with Pickup instructions
  IF NEW.status = 'ready' AND (OLD.status IS NULL OR OLD.status <> 'ready') THEN
    INSERT INTO public.notifications (user_id, order_id, type, title, body)
    VALUES (
      NEW.customer_id,
      NEW.id,
      'order_status',
      'Prints Ready for Pickup! 📄',
      'Your prints are ready at ' || COALESCE(v_shop.name, 'the shop') || '. Open the app to view your 4-digit pickup code.'
    );
  END IF;

  -- 4. Order Rejected -> Notify Customer
  IF NEW.status = 'rejected' AND (OLD.status IS NULL OR OLD.status <> 'rejected') THEN
    INSERT INTO public.notifications (user_id, order_id, type, title, body)
    VALUES (
      NEW.customer_id,
      NEW.id,
      'refund',
      'Order Rejected - Full Refund Initiated',
      'The shop could not fulfill order #' || NEW.id || '. A full refund of ₹' || NEW.total || ' has been initiated.'
    );
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_order_notification_dispatch ON public.orders;
CREATE TRIGGER trg_order_notification_dispatch
  AFTER INSERT OR UPDATE OF status ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_order_notification_dispatch();

-- 12. Row Level Security (RLS) Configuration
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.device_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_access_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;

-- Notifications RLS
DROP POLICY IF EXISTS "Users can read own notifications" ON public.notifications;
CREATE POLICY "Users can read own notifications"
  ON public.notifications FOR SELECT
  USING (user_id = auth.uid()::text);

DROP POLICY IF EXISTS "Users can mark own notifications read" ON public.notifications;
CREATE POLICY "Users can mark own notifications read"
  ON public.notifications FOR UPDATE
  USING (user_id = auth.uid()::text);

-- Device tokens RLS
DROP POLICY IF EXISTS "Users manage own device tokens" ON public.device_tokens;
CREATE POLICY "Users manage own device tokens"
  ON public.device_tokens FOR ALL
  USING (user_id = auth.uid()::text);

-- Reviews RLS
DROP POLICY IF EXISTS "Anyone can view approved shop reviews" ON public.reviews;
CREATE POLICY "Anyone can view approved shop reviews"
  ON public.reviews FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Customers can create review for completed order" ON public.reviews;
CREATE POLICY "Customers can create review for completed order"
  ON public.reviews FOR INSERT
  WITH CHECK (
    customer_id = auth.uid()::text
    AND EXISTS (
      SELECT 1 FROM public.orders 
      WHERE id = reviews.order_id 
        AND customer_id = auth.uid()::text 
        AND status = 'completed'
    )
  );

-- Order access logs RLS
DROP POLICY IF EXISTS "Users and shops can view their access logs" ON public.order_access_logs;
CREATE POLICY "Users and shops can view their access logs"
  ON public.order_access_logs FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_access_logs.order_id
        AND (o.customer_id = auth.uid()::text OR EXISTS (
          SELECT 1 FROM public.shops s WHERE s.id = o.shop_id AND s.owner_id = auth.uid()
        ))
    )
  );

-- 13. Enable Supabase Realtime Publication safely
DO $$
BEGIN
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.orders;
  EXCEPTION WHEN duplicate_object OR undefined_table THEN
    NULL;
  END;

  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.shops;
  EXCEPTION WHEN duplicate_object OR undefined_table THEN
    NULL;
  END;

  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
  EXCEPTION WHEN duplicate_object OR undefined_table THEN
    NULL;
  END;
END $$;

-- 14. pg_cron Scheduling (Production Database Scheduling)
-- Note: Run in Supabase SQL editor when pg_cron extension is enabled:
-- CREATE EXTENSION IF NOT EXISTS pg_cron;
-- SELECT cron.schedule('hourly-file-cleanup', '0 * * * *', 'SELECT public.cleanup_expired_order_files();');
-- SELECT cron.schedule('auto-close-stale-shops', '*/5 * * * *', 'SELECT public.auto_close_inactive_shops();');
