import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { SEED_SHOPS, ShopsService } from '@/lib/shopsService';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const lat = parseFloat(searchParams.get('lat') || '12.9352');
    const lng = parseFloat(searchParams.get('lng') || '77.6245');
    const radius = parseFloat(searchParams.get('radius') || '10');
    const openOnly = searchParams.get('openOnly') === 'true';
    const search = searchParams.get('search')?.toLowerCase() || '';

    let shops: any[] = [];

    try {
      // Query PostGIS RPC function: public.nearby_shops(lat, lng, radius)
      const sql = `SELECT * FROM public.nearby_shops($1, $2, $3);`;
      const res = await query(sql, [lat, lng, radius]);

      shops = res.rows.map((row: any) => ({
        id: row.id,
        owner_id: row.owner_id,
        name: row.name,
        phone: row.phone,
        address: row.address,
        pincode: row.pincode,
        latitude: parseFloat(row.latitude),
        longitude: parseFloat(row.longitude),
        opens_at: row.opens_at,
        closes_at: row.closes_at,
        working_days: row.working_days || [],
        is_open: row.is_open,
        gst_number: row.gst_number,
        photos: row.photos || [],
        status: row.status,
        rating: parseFloat(row.rating || '4.5'),
        review_count: parseInt(row.review_count || '0', 10),
        distance_km: parseFloat(row.distance_km || '0'),
        starting_price: parseFloat(row.starting_price || '2.0'),
      }));
    } catch (dbErr) {
      console.warn('Database unavailable for nearby_shops, using seed shops:', dbErr);
      shops = SEED_SHOPS.map((s) => ({
        ...s,
        distance_km: ShopsService.calculateDistanceKm(lat, lng, s.latitude, s.longitude),
      })).filter((s) => s.distance_km <= radius);
    }

    if (openOnly) {
      shops = shops.filter((s: any) => s.is_open);
    }

    if (search) {
      shops = shops.filter(
        (s: any) =>
          s.name.toLowerCase().includes(search) ||
          s.address.toLowerCase().includes(search) ||
          s.pincode.includes(search)
      );
    }

    return NextResponse.json({ success: true, count: shops.length, shops });
  } catch (error: any) {
    console.error('Fetch Nearby Shops Error:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to fetch nearby shops.' },
      { status: 500 }
    );
  }
}
