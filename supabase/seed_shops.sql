-- ==============================================================================
-- EAZYPRINT: Seed 5 Sample Xerox Shops in Bangalore, India
-- ==============================================================================

-- Shop 1: Koramangala 6th Block (Sri Balaji Xerox)
INSERT INTO public.shops (
  id, owner_id, name, phone, address, pincode, location, opens_at, closes_at, working_days, is_open, gst_number, photos, status, rating, review_count
) VALUES (
  'shop-blr-01',
  '00000000-0000-0000-0000-000000000001',
  'Sri Balaji Xerox & Digital Color Lab',
  '+919123456789',
  'Shop 4, 5th Cross, 60 Feet Road, 6th Block, Koramangala, Bengaluru',
  '560095',
  ST_SetSRID(ST_MakePoint(77.6245, 12.9352), 4326)::geography,
  '08:30',
  '22:00',
  ARRAY['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  true,
  '29ABCDE1234F1Z5',
  ARRAY['https://images.unsplash.com/photo-1568667256549-094345857637?auto=format&fit=crop&w=600&q=80', 'https://images.unsplash.com/photo-1589330694653-ded6df03f754?auto=format&fit=crop&w=600&q=80'],
  'approved',
  4.8,
  142
) ON CONFLICT (id) DO UPDATE SET is_open = EXCLUDED.is_open;

-- Shop 2: Koramangala 5th Block (QuickPrint near College)
INSERT INTO public.shops (
  id, owner_id, name, phone, address, pincode, location, opens_at, closes_at, working_days, is_open, gst_number, photos, status, rating, review_count
) VALUES (
  'shop-blr-02',
  '00000000-0000-0000-0000-000000000002',
  'QuickPrint & Xerox Hub (Near College)',
  '+919845123456',
  'Opposite Jyoti Nivas College, 1st Main, Koramangala 5th Block, Bengaluru',
  '560095',
  ST_SetSRID(ST_MakePoint(77.6189, 12.9341), 4326)::geography,
  '08:00',
  '21:30',
  ARRAY['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
  true,
  '29FGHIJ5678K2Z6',
  ARRAY['https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=600&q=80'],
  'approved',
  4.6,
  98
) ON CONFLICT (id) DO UPDATE SET is_open = EXCLUDED.is_open;

-- Shop 3: Indiranagar 100ft Road (PrintZone)
INSERT INTO public.shops (
  id, owner_id, name, phone, address, pincode, location, opens_at, closes_at, working_days, is_open, gst_number, photos, status, rating, review_count
) VALUES (
  'shop-blr-03',
  '00000000-0000-0000-0000-000000000003',
  'PrintZone & Document Station',
  '+919731234567',
  '100ft Road, 12th Main, HAL 2nd Stage, Indiranagar, Bengaluru',
  '560038',
  ST_SetSRID(ST_MakePoint(77.6412, 12.9719), 4326)::geography,
  '09:00',
  '21:00',
  ARRAY['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  false,
  NULL,
  ARRAY['https://images.unsplash.com/photo-1544717305-2782549b5136?auto=format&fit=crop&w=600&q=80'],
  'approved',
  4.7,
  85
) ON CONFLICT (id) DO UPDATE SET is_open = EXCLUDED.is_open;

-- Shop 4: HSR Layout Sector 1 (Om Sai Digital)
INSERT INTO public.shops (
  id, owner_id, name, phone, address, pincode, location, opens_at, closes_at, working_days, is_open, gst_number, photos, status, rating, review_count
) VALUES (
  'shop-blr-04',
  '00000000-0000-0000-0000-000000000004',
  'Om Sai Digital Prints & Spiral Binder',
  '+919945678901',
  '27th Main Road, Sector 1, HSR Layout, Bengaluru',
  '560102',
  ST_SetSRID(ST_MakePoint(77.6446, 12.9121), 4326)::geography,
  '08:30',
  '22:30',
  ARRAY['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
  true,
  '29KLMNO9012P3Z7',
  ARRAY['https://images.unsplash.com/photo-1516321318423-f06f85e504b3?auto=format&fit=crop&w=600&q=80'],
  'approved',
  4.9,
  210
) ON CONFLICT (id) DO UPDATE SET is_open = EXCLUDED.is_open;

-- Shop 5: BTM Layout 2nd Stage (National Xerox)
INSERT INTO public.shops (
  id, owner_id, name, phone, address, pincode, location, opens_at, closes_at, working_days, is_open, gst_number, photos, status, rating, review_count
) VALUES (
  'shop-blr-05',
  '00000000-0000-0000-0000-000000000005',
  'National Xerox & Stationary Mart',
  '+919886543210',
  'Near Forum South Mall, 10th Cross, BTM Layout 2nd Stage, Bengaluru',
  '560076',
  ST_SetSRID(ST_MakePoint(77.6101, 12.9165), 4326)::geography,
  '09:00',
  '20:30',
  ARRAY['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
  true,
  NULL,
  ARRAY['https://images.unsplash.com/photo-1524995997946-a1c2e315a42f?auto=format&fit=crop&w=600&q=80'],
  'approved',
  4.5,
  64
) ON CONFLICT (id) DO UPDATE SET is_open = EXCLUDED.is_open;

-- Seed standard prices for all 5 shops
INSERT INTO public.shop_prices (shop_id, item_key, label, category, price, is_enabled, unit)
VALUES
  ('shop-blr-01', 'bw_a4_single', 'B&W A4 (Single Sided)', 'bw', 2.0, true, 'per page'),
  ('shop-blr-01', 'bw_a4_double', 'B&W A4 (Double Sided)', 'bw', 3.0, true, 'per sheet'),
  ('shop-blr-01', 'bw_a3', 'B&W A3 Size', 'bw', 5.0, true, 'per page'),
  ('shop-blr-01', 'color_a4', 'Color Print A4', 'color', 10.0, true, 'per page'),
  ('shop-blr-01', 'color_a3', 'Color Print A3', 'color', 20.0, true, 'per page'),
  ('shop-blr-01', 'spiral_binding', 'Spiral Binding (up to 100 pgs)', 'extra', 35.0, true, 'per book'),
  ('shop-blr-01', 'lamination', 'Lamination (A4 Document)', 'extra', 25.0, true, 'per sheet'),
  ('shop-blr-01', 'passport_photo', 'Passport Size Photos (8 pcs)', 'extra', 60.0, true, 'per set'),

  ('shop-blr-02', 'bw_a4_single', 'B&W A4 (Single Sided)', 'bw', 1.5, true, 'per page'),
  ('shop-blr-02', 'bw_a4_double', 'B&W A4 (Double Sided)', 'bw', 2.5, true, 'per sheet'),
  ('shop-blr-02', 'color_a4', 'Color Print A4', 'color', 8.0, true, 'per page'),
  ('shop-blr-02', 'spiral_binding', 'Spiral Binding', 'extra', 30.0, true, 'per book')
ON CONFLICT (shop_id, item_key) DO UPDATE SET price = EXCLUDED.price;
