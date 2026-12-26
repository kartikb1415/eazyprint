import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { getSessionFromRequest, verifyShopOwnership } from '@/lib/session';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const ownerId = searchParams.get('ownerId');
    const shopId = searchParams.get('shopId');

    if (!ownerId && !shopId) {
      return NextResponse.json({ error: 'ownerId or shopId is required.' }, { status: 400 });
    }

    if (ownerId) {
      const session = getSessionFromRequest(request);
      if (!session) {
        return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
      }
      if (ownerId !== session.userId) {
        return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
      }
    }

    const shopRes = ownerId
      ? await query(`SELECT *, ST_Y(location::geometry) AS latitude, ST_X(location::geometry) AS longitude FROM public.shops WHERE owner_id = $1 LIMIT 1`, [ownerId])
      : await query(`SELECT *, ST_Y(location::geometry) AS latitude, ST_X(location::geometry) AS longitude FROM public.shops WHERE id = $1 LIMIT 1`, [shopId]);

    if (shopRes.rows.length === 0) {
      return NextResponse.json({ shop: null });
    }

    const shop = shopRes.rows[0];

    // Fetch prices
    const pricesRes = await query(
      `SELECT * FROM public.shop_prices WHERE shop_id = $1 ORDER BY category, price`,
      [shop.id]
    );

    shop.prices = pricesRes.rows;
    return NextResponse.json({ success: true, shop });
  } catch (error: any) {
    console.error('Get Owner Shop Error:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to fetch owner shop.' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const session = getSessionFromRequest(request);
    if (!session) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
    }

    const body = await request.json();
    const {
      id,
      owner_id: requestedOwnerId,
      name,
      phone,
      address,
      pincode,
      latitude = 12.9352,
      longitude = 77.6245,
      opens_at = '09:00',
      closes_at = '21:30',
      working_days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
      is_open = true,
      gst_number = null,
      photos = [],
      status = 'approved',
    } = body;

    if (requestedOwnerId && requestedOwnerId !== session.userId) {
      return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
    }
    const owner_id = session.userId;

    const shopId = id || `shop_${Date.now()}`;

    const sql = `
      INSERT INTO public.shops (
        id, owner_id, name, phone, address, pincode,
        location, opens_at, closes_at, working_days,
        is_open, gst_number, photos, status, updated_at
      ) VALUES (
        $1, $2, $3, $4, $5, $6,
        ST_SetSRID(ST_MakePoint($7, $8), 4326)::geography,
        $9, $10, $11, $12, $13, $14, $15, NOW()
      )
      ON CONFLICT (id) DO UPDATE SET
        name = EXCLUDED.name,
        phone = EXCLUDED.phone,
        address = EXCLUDED.address,
        pincode = EXCLUDED.pincode,
        location = EXCLUDED.location,
        opens_at = EXCLUDED.opens_at,
        closes_at = EXCLUDED.closes_at,
        working_days = EXCLUDED.working_days,
        is_open = EXCLUDED.is_open,
        gst_number = EXCLUDED.gst_number,
        photos = EXCLUDED.photos,
        updated_at = NOW()
      RETURNING *, ST_Y(location::geometry) AS latitude, ST_X(location::geometry) AS longitude;
    `;

    const res = await query(sql, [
      shopId,
      owner_id,
      name,
      phone,
      address,
      pincode,
      longitude,
      latitude,
      opens_at,
      closes_at,
      working_days,
      is_open,
      gst_number,
      photos,
      status,
    ]);

    return NextResponse.json({ success: true, shop: res.rows[0] });
  } catch (error: any) {
    console.error('Save Shop Error:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to save shop.' },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const session = getSessionFromRequest(request);
    if (!session) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
    }

    const { shopId, is_open } = await request.json();

    if (!shopId) {
      return NextResponse.json({ error: 'shopId is required.' }, { status: 400 });
    }

    const authCheck = await verifyShopOwnership(session, shopId, query);
    if (!authCheck.authorized) {
      return NextResponse.json({ error: authCheck.error }, { status: authCheck.status || 403 });
    }

    const res = await query(
      `UPDATE public.shops SET is_open = $1, updated_at = NOW() WHERE id = $2 RETURNING *`,
      [is_open, shopId]
    );

    return NextResponse.json({ success: true, shop: res.rows[0] });
  } catch (error: any) {
    console.error('Toggle Shop Error:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to toggle shop status.' },
      { status: 500 }
    );
  }
}
