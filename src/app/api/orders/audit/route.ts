import { NextResponse } from 'next/server';
import { query } from '@/lib/db';

export async function POST(request: Request) {
  try {
    const { orderId, actorId, actorRole = 'shop_owner', action, fileId } = await request.json();

    if (!orderId || !actorId || !action) {
      return NextResponse.json(
        { error: 'orderId, actorId, and action are required.' },
        { status: 400 }
      );
    }

    const ip = request.headers.get('x-forwarded-for') || '127.0.0.1';

    await query(
      `INSERT INTO public.order_access_logs (order_id, actor_id, actor_role, action, file_id, ip_address, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, NOW());`,
      [orderId, actorId, actorRole, action, fileId || null, ip]
    );

    return NextResponse.json({ success: true, message: 'Audit entry recorded.' });
  } catch (err: any) {
    console.error('Audit Logging Error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
