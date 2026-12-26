import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { getSessionFromRequest, verifyShopOwnership } from '@/lib/session';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const shopId = searchParams.get('shopId');

    if (!shopId) {
      return NextResponse.json({ error: 'shopId is required.' }, { status: 400 });
    }

    const res = await query(
      `SELECT * FROM public.shop_prices WHERE shop_id = $1 ORDER BY category, price`,
      [shopId]
    );

    return NextResponse.json({ success: true, prices: res.rows });
  } catch (error: any) {
    console.error('Get Prices Error:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to fetch prices.' },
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

    const { shopId, prices } = await request.json();

    if (!shopId || !Array.isArray(prices)) {
      return NextResponse.json({ error: 'shopId and prices array are required.' }, { status: 400 });
    }

    const authCheck = await verifyShopOwnership(session, shopId, query);
    if (!authCheck.authorized) {
      return NextResponse.json({ error: authCheck.error }, { status: authCheck.status || 403 });
    }

    for (const p of prices) {
      await query(
        `INSERT INTO public.shop_prices (shop_id, item_key, label, category, price, is_enabled, unit, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
         ON CONFLICT (shop_id, item_key) DO UPDATE
         SET price = EXCLUDED.price,
             is_enabled = EXCLUDED.is_enabled,
             label = EXCLUDED.label,
             category = EXCLUDED.category,
             unit = EXCLUDED.unit,
             updated_at = NOW();`,
        [shopId, p.item_key, p.label, p.category, p.price, p.is_enabled ?? true, p.unit || 'per page']
      );
    }

    return NextResponse.json({ success: true, message: 'Prices updated successfully.' });
  } catch (error: any) {
    console.error('Update Prices Error:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to update prices.' },
      { status: 500 }
    );
  }
}
