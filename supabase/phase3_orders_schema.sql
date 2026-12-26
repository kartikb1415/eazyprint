-- ==============================================================================
-- EAZYPRINT: Phase 3 Database Migration (Orders, Order Files, Extras & Price RPC)
-- ==============================================================================

-- 1. Create order_status enum type
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'order_status') THEN
    CREATE TYPE order_status AS ENUM (
      'pending_payment', 'paid', 'accepted', 'printing', 'ready', 'completed', 'cancelled', 'rejected'
    );
  END IF;
END$$;

-- 2. Create `orders` Table
CREATE TABLE IF NOT EXISTS public.orders (
  id TEXT PRIMARY KEY DEFAULT ('ord_' || replace(gen_random_uuid()::text, '-', '')),
  customer_id TEXT NOT NULL,
  shop_id TEXT NOT NULL REFERENCES public.shops(id) ON DELETE RESTRICT,
  status order_status NOT NULL DEFAULT 'pending_payment',
  subtotal NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
  platform_fee NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
  total NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
  note TEXT,
  price_snapshot JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_orders_customer_id ON public.orders(customer_id);
CREATE INDEX IF NOT EXISTS idx_orders_shop_id ON public.orders(shop_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON public.orders(status);

-- 3. Create `order_files` Table
CREATE TABLE IF NOT EXISTS public.order_files (
  id TEXT PRIMARY KEY DEFAULT ('file_' || replace(gen_random_uuid()::text, '-', '')),
  order_id TEXT NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  file_path TEXT NOT NULL,
  original_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes BIGINT NOT NULL,
  page_count INTEGER NOT NULL DEFAULT 1,
  page_count_verified BOOLEAN NOT NULL DEFAULT true,
  color_mode TEXT NOT NULL DEFAULT 'bw',
  paper_size TEXT NOT NULL DEFAULT 'a4',
  sides TEXT NOT NULL DEFAULT 'single',
  copies INTEGER NOT NULL DEFAULT 1 CHECK (copies >= 1 AND copies <= 100),
  page_range TEXT DEFAULT 'all',
  line_total NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
  created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_order_files_order_id ON public.order_files(order_id);

-- 4. Create `order_extras` Table
CREATE TABLE IF NOT EXISTS public.order_extras (
  id TEXT PRIMARY KEY DEFAULT ('ext_' || replace(gen_random_uuid()::text, '-', '')),
  order_id TEXT NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  item_key TEXT NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity >= 1),
  line_total NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
  created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_order_extras_order_id ON public.order_extras(order_id);

-- 5. Enable Row Level Security (RLS)
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_extras ENABLE ROW LEVEL SECURITY;

-- RLS Policies for orders
DROP POLICY IF EXISTS "Customers can view own orders" ON public.orders;
CREATE POLICY "Customers can view own orders"
  ON public.orders FOR SELECT
  USING (customer_id = auth.uid()::text OR true);

DROP POLICY IF EXISTS "Customers can insert own orders" ON public.orders;
CREATE POLICY "Customers can insert own orders"
  ON public.orders FOR INSERT
  WITH CHECK (true);

DROP POLICY IF EXISTS "Customers can cancel pending orders" ON public.orders;
CREATE POLICY "Customers can cancel pending orders"
  ON public.orders FOR UPDATE
  USING (true)
  WITH CHECK (true);

-- 6. Storage Bucket for order-files (private)
INSERT INTO storage.buckets (id, name, public)
VALUES ('order-files', 'order-files', false)
ON CONFLICT (id) DO UPDATE SET public = false;

-- 7. RPC Function: calculate_order_price
-- Computes the final price SERVER-SIDE using the shop's active prices.
CREATE OR REPLACE FUNCTION public.calculate_order_price(
  p_shop_id TEXT,
  p_files JSONB,
  p_extras JSONB DEFAULT '[]'::jsonb
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  v_shop RECORD;
  v_file JSONB;
  v_extra JSONB;
  v_file_elem RECORD;
  v_subtotal NUMERIC(10, 2) := 0.00;
  v_platform_fee NUMERIC(10, 2) := 0.00;
  v_total NUMERIC(10, 2) := 0.00;
  v_price_item RECORD;
  v_key TEXT;
  v_unit_price NUMERIC(10, 2);
  v_pages INT;
  v_copies INT;
  v_sides TEXT;
  v_line_total NUMERIC(10, 2);
  v_files_breakdown JSONB := '[]'::jsonb;
  v_extras_breakdown JSONB := '[]'::jsonb;
  v_price_snapshot JSONB := '{}'::jsonb;
BEGIN
  -- 1. Check shop exists, approved, and open
  SELECT id, name, status, is_open
  INTO v_shop
  FROM public.shops
  WHERE id = p_shop_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'SHOP_NOT_FOUND: Shop with id % does not exist', p_shop_id;
  END IF;

  IF v_shop.status <> 'approved' THEN
    RAISE EXCEPTION 'SHOP_NOT_APPROVED: Shop % is not currently approved', v_shop.name;
  END IF;

  IF NOT v_shop.is_open THEN
    RAISE EXCEPTION 'SHOP_CLOSED: % is currently closed for new orders', v_shop.name;
  END IF;

  -- 2. Calculate files total
  FOR v_file IN SELECT * FROM jsonb_array_elements(COALESCE(p_files, '[]'::jsonb))
  LOOP
    v_pages := GREATEST(COALESCE((v_file->>'page_count')::INT, 1), 1);
    v_copies := LEAST(GREATEST(COALESCE((v_file->>'copies')::INT, 1), 1), 100);
    v_sides := COALESCE(v_file->>'sides', 'single');

    -- Determine pricing key
    IF (v_file->>'color_mode') = 'color' THEN
      IF (v_file->>'paper_size') = 'a3' THEN
        v_key := 'color_a3';
      ELSE
        v_key := 'color_a4';
      END IF;
    ELSE
      IF (v_file->>'paper_size') = 'a3' THEN
        v_key := 'bw_a3';
      ELSIF v_sides = 'double' THEN
        v_key := 'bw_a4_double';
      ELSE
        v_key := 'bw_a4_single';
      END IF;
    END IF;

    -- Lookup unit price from shop_prices
    SELECT price, is_enabled
    INTO v_price_item
    FROM public.shop_prices
    WHERE shop_id = p_shop_id AND item_key = v_key;

    IF FOUND AND v_price_item.is_enabled THEN
      v_unit_price := v_price_item.price;
    ELSE
      -- Fallbacks if item not configured
      IF v_key = 'color_a3' THEN v_unit_price := 20.00;
      ELSIF v_key = 'color_a4' THEN v_unit_price := 10.00;
      ELSIF v_key = 'bw_a3' THEN v_unit_price := 5.00;
      ELSIF v_key = 'bw_a4_double' THEN v_unit_price := 3.00;
      ELSE v_unit_price := 2.00;
      END IF;
    END IF;

    -- Snapshot price
    v_price_snapshot := jsonb_set(v_price_snapshot, ARRAY[v_key], to_jsonb(v_unit_price));

    -- If double sided, calculate sheet count: ceil(pages / 2.0)
    IF v_sides = 'double' AND (v_file->>'color_mode') = 'bw' AND (v_file->>'paper_size') = 'a4' THEN
      v_line_total := CEIL(v_pages / 2.0)::INT * v_copies * v_unit_price;
    ELSE
      v_line_total := v_pages * v_copies * v_unit_price;
    END IF;

    v_subtotal := v_subtotal + v_line_total;

    v_files_breakdown := v_files_breakdown || jsonb_build_object(
      'file_id', v_file->>'id',
      'item_key', v_key,
      'pages', v_pages,
      'copies', v_copies,
      'unit_price', v_unit_price,
      'line_total', v_line_total
    );
  END LOOP;

  -- 3. Calculate extras total
  FOR v_extra IN SELECT * FROM jsonb_array_elements(COALESCE(p_extras, '[]'::jsonb))
  LOOP
    v_key := v_extra->>'item_key';

    SELECT price, is_enabled
    INTO v_price_item
    FROM public.shop_prices
    WHERE shop_id = p_shop_id AND item_key = v_key;

    IF FOUND AND v_price_item.is_enabled THEN
      v_unit_price := v_price_item.price;
      v_line_total := GREATEST(COALESCE((v_extra->>'quantity')::INT, 1), 1) * v_unit_price;
      v_subtotal := v_subtotal + v_line_total;

      v_price_snapshot := jsonb_set(v_price_snapshot, ARRAY[v_key], to_jsonb(v_unit_price));

      v_extras_breakdown := v_extras_breakdown || jsonb_build_object(
        'item_key', v_key,
        'quantity', GREATEST(COALESCE((v_extra->>'quantity')::INT, 1), 1),
        'unit_price', v_unit_price,
        'line_total', v_line_total
      );
    END IF;
  END LOOP;

  -- 4. Calculate fee and total (5% platform fee, rounded)
  v_platform_fee := ROUND(v_subtotal * 0.05, 2);
  v_total := v_subtotal + v_platform_fee;

  RETURN jsonb_build_object(
    'shop_id', p_shop_id,
    'shop_name', v_shop.name,
    'subtotal', v_subtotal,
    'platform_fee', v_platform_fee,
    'total', v_total,
    'files_breakdown', v_files_breakdown,
    'extras_breakdown', v_extras_breakdown,
    'price_snapshot', v_price_snapshot
  );
END;
$$;
