import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { getSessionFromRequest, verifyShopOwnership } from '@/lib/session';

export async function POST(request: Request) {
  try {
    const session = getSessionFromRequest(request);
    if (!session) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
    }

    const { shopId } = await request.json();

    if (!shopId) {
      return NextResponse.json({ error: 'shopId is required.' }, { status: 400 });
    }

    const authCheck = await verifyShopOwnership(session, shopId, query);
    if (!authCheck.authorized) {
      return NextResponse.json({ error: authCheck.error }, { status: authCheck.status || 403 });
    }

    await query(
      `UPDATE public.shops 
       SET last_seen_at = NOW(), updated_at = NOW() 
       WHERE id = $1;`,
      [shopId]
    );

    return NextResponse.json({ success: true, timestamp: new Date().toISOString() });
  } catch (err: any) {
    console.error('Shop Heartbeat Error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const shopId = searchParams.get('shopId');

    if (!shopId) {
      return NextResponse.json({ error: 'shopId is required.' }, { status: 400 });
    }

    const res = await query(
      `SELECT id, is_open, last_seen_at,
              (last_seen_at > NOW() - INTERVAL '15 minutes') as is_active
       FROM public.shops WHERE id = $1 LIMIT 1;`,
      [shopId]
    );

    if (res.rows.length === 0) {
      return NextResponse.json({ error: 'Shop not found' }, { status: 404 });
    }

    const row = res.rows[0];
    return NextResponse.json({
      success: true,
      shop_id: row.id,
      is_open: row.is_open,
      is_active: Boolean(row.is_active),
      last_seen_at: row.last_seen_at,
    });
  } catch (err: any) {
    console.error('Get Shop Presence Error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
