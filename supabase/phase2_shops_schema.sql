-- ==============================================================================
-- EAZYPRINT: Phase 2 Database Migration (Shops, PostGIS, Prices & Storage)
-- ==============================================================================

-- 1. Enable PostGIS Extension for geospatial queries
CREATE EXTENSION IF NOT EXISTS postgis;

-- 2. Create Custom Enum Types if not existing
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'shop_status') THEN
    CREATE TYPE shop_status AS ENUM ('pending', 'approved', 'rejected');
  END IF;
END$$;

-- Add admin flag to profiles if not present
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS is_admin BOOLEAN DEFAULT FALSE;

-- 3. Create `shops` Table
CREATE TABLE IF NOT EXISTS public.shops (
  id TEXT PRIMARY KEY,
  owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  address TEXT NOT NULL,
  pincode TEXT NOT NULL,
  location GEOGRAPHY(Point, 4326) NOT NULL,
  opens_at TEXT NOT NULL DEFAULT '09:00',
  closes_at TEXT NOT NULL DEFAULT '21:30',
  working_days TEXT[] NOT NULL DEFAULT ARRAY['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  is_open BOOLEAN NOT NULL DEFAULT TRUE,
  gst_number TEXT,
  photos TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  status shop_status NOT NULL DEFAULT 'pending',
  rating NUMERIC(2, 1) DEFAULT 4.8,
  review_count INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  CONSTRAINT unique_owner_shop UNIQUE (owner_id)
);

-- Spatial index for high performance geo-distance queries
CREATE INDEX IF NOT EXISTS idx_shops_location ON public.shops USING GIST(location);
CREATE INDEX IF NOT EXISTS idx_shops_status ON public.shops(status);
CREATE INDEX IF NOT EXISTS idx_shops_is_open ON public.shops(is_open);

-- 4. Create `shop_prices` Table
CREATE TABLE IF NOT EXISTS public.shop_prices (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  shop_id TEXT NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  item_key TEXT NOT NULL,
  label TEXT NOT NULL,
  category TEXT NOT NULL, -- 'bw', 'color', 'extra'
  price NUMERIC(10, 2) NOT NULL CHECK (price >= 0),
  is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  unit TEXT NOT NULL DEFAULT 'per page',
  created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  CONSTRAINT unique_shop_price_item UNIQUE (shop_id, item_key)
);

CREATE INDEX IF NOT EXISTS idx_shop_prices_shop_id ON public.shop_prices(shop_id);

-- 5. Enable Row Level Security (RLS)
ALTER TABLE public.shops ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shop_prices ENABLE ROW LEVEL SECURITY;

-- ----------------------------------------------------
-- RLS Policies for `shops`
-- ----------------------------------------------------

-- Policy: Anyone can read APPROVED shops
DROP POLICY IF EXISTS "Public can view approved shops" ON public.shops;
CREATE POLICY "Public can view approved shops"
  ON public.shops
  FOR SELECT
  USING (
    status = 'approved' OR 
    auth.uid() = owner_id OR
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_admin = true)
  );

-- Policy: Owners can insert their shop
DROP POLICY IF EXISTS "Owners can insert their shop" ON public.shops;
CREATE POLICY "Owners can insert their shop"
  ON public.shops
  FOR INSERT
  WITH CHECK (auth.uid() = owner_id);

-- Policy: Owners can update their shop
DROP POLICY IF EXISTS "Owners can update their shop" ON public.shops;
CREATE POLICY "Owners can update their shop"
  ON public.shops
  FOR UPDATE
  USING (
    auth.uid() = owner_id OR
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_admin = true)
  )
  WITH CHECK (
    auth.uid() = owner_id OR
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_admin = true)
  );

-- ----------------------------------------------------
-- RLS Policies for `shop_prices`
-- ----------------------------------------------------

-- Policy: Anyone can read prices for visible shops
DROP POLICY IF EXISTS "Public can view prices for visible shops" ON public.shop_prices;
CREATE POLICY "Public can view prices for visible shops"
  ON public.shop_prices
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.shops 
      WHERE shops.id = shop_prices.shop_id 
      AND (shops.status = 'approved' OR shops.owner_id = auth.uid())
    )
  );

-- Policy: Owners can insert/update/delete prices for their shop
DROP POLICY IF EXISTS "Owners can manage prices for their shop" ON public.shop_prices;
CREATE POLICY "Owners can manage prices for their shop"
  ON public.shop_prices
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.shops 
      WHERE shops.id = shop_prices.shop_id 
      AND shops.owner_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.shops 
      WHERE shops.id = shop_prices.shop_id 
      AND shops.owner_id = auth.uid()
    )
  );

-- ----------------------------------------------------
-- 6. RPC Function: `nearby_shops`
-- Returns approved shops within radius_km, with distance in km, nearest first
-- ----------------------------------------------------
CREATE OR REPLACE FUNCTION public.nearby_shops(
  lat DOUBLE PRECISION,
  lng DOUBLE PRECISION,
  radius_km DOUBLE PRECISION DEFAULT 5.0
)
RETURNS TABLE (
  id TEXT,
  owner_id UUID,
  name TEXT,
  phone TEXT,
  address TEXT,
  pincode TEXT,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  opens_at TEXT,
  closes_at TEXT,
  working_days TEXT[],
  is_open BOOLEAN,
  gst_number TEXT,
  photos TEXT[],
  status shop_status,
  rating NUMERIC,
  review_count INTEGER,
  distance_km NUMERIC,
  starting_price NUMERIC
)
LANGUAGE sql
STABLE
AS $$
  SELECT 
    s.id,
    s.owner_id,
    s.name,
    s.phone,
    s.address,
    s.pincode,
    ST_Y(s.location::geometry) AS latitude,
    ST_X(s.location::geometry) AS longitude,
    s.opens_at,
    s.closes_at,
    s.working_days,
    s.is_open,
    s.gst_number,
    s.photos,
    s.status,
    s.rating,
    s.review_count,
    ROUND((ST_Distance(s.location, ST_SetSRID(ST_MakePoint(lng, lat), 4326)::geography) / 1000.0)::NUMERIC, 2) AS distance_km,
    COALESCE(
      (SELECT MIN(price) FROM public.shop_prices sp WHERE sp.shop_id = s.id AND sp.item_key = 'bw_a4_single' AND sp.is_enabled = true),
      2.0
    ) AS starting_price
  FROM public.shops s
  WHERE s.status = 'approved'
    AND ST_DWithin(
      s.location, 
      ST_SetSRID(ST_MakePoint(lng, lat), 4326)::geography, 
      radius_km * 1000.0
    )
  ORDER BY distance_km ASC;
$$;

-- ----------------------------------------------------
-- 7. Supabase Storage: Bucket for shop photos
-- ----------------------------------------------------
INSERT INTO storage.buckets (id, name, public)
VALUES ('shop-photos', 'shop-photos', true)
ON CONFLICT (id) DO NOTHING;

-- Public can read photos
DROP POLICY IF EXISTS "Public can view shop photos" ON storage.objects;
CREATE POLICY "Public can view shop photos"
  ON storage.objects
  FOR SELECT
  USING (bucket_id = 'shop-photos');

-- Authenticated shop owners can upload photos
DROP POLICY IF EXISTS "Owners can upload shop photos" ON storage.objects;
CREATE POLICY "Owners can upload shop photos"
  ON storage.objects
  FOR INSERT
  WITH CHECK (bucket_id = 'shop-photos' AND auth.role() = 'authenticated');

-- ----------------------------------------------------
-- 8. Enable Realtime Replication for `shops`
-- ----------------------------------------------------
ALTER PUBLICATION supabase_realtime ADD TABLE public.shops;
