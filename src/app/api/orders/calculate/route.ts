import { NextResponse } from 'next/server';
import { query } from '@/lib/db';

export async function POST(request: Request) {
  try {
    const { shopId, files, extras } = await request.json();

    if (!shopId) {
      return NextResponse.json({ error: 'Shop ID is required.' }, { status: 400 });
    }

    // Call server-side calculate_order_price RPC
    const sql = `
      SELECT public.calculate_order_price($1, $2::jsonb, $3::jsonb) AS result;
    `;

    const res = await query(sql, [
      shopId,
      JSON.stringify(files || []),
      JSON.stringify(extras || []),
    ]);

    const result = res.rows[0]?.result;

    return NextResponse.json({
      success: true,
      calculation: result,
    });
  } catch (error: any) {
    console.error('Calculate Order Price Error:', error);
    const msg = error.message || 'Price calculation failed.';

    if (msg.includes('SHOP_CLOSED')) {
      return NextResponse.json({ error: 'This shop is currently closed and not accepting new orders.' }, { status: 400 });
    }
    if (msg.includes('SHOP_NOT_APPROVED')) {
      return NextResponse.json({ error: 'This shop is not currently approved for ordering.' }, { status: 400 });
    }

    return NextResponse.json(
      { error: msg },
      { status: 500 }
    );
  }
}
