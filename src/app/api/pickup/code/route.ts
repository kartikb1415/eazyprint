import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import crypto from 'crypto';
import { getSessionFromRequest, getPickupSalt } from '@/lib/session';

export async function GET(request: Request) {
  try {
    const session = getSessionFromRequest(request);
    if (!session) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const orderId = searchParams.get('orderId');
    const customerId = searchParams.get('customerId') || session.userId;

    if (!orderId || !customerId) {
      return NextResponse.json(
        { error: 'orderId and customerId are required.' },
        { status: 400 }
      );
    }

    if (customerId !== session.userId) {
      return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
    }

    const orderRes = await query(
      `SELECT id, customer_id, shop_id, status, pickup_otp_hash, ready_at
       FROM public.orders
       WHERE id = $1 AND customer_id = $2
       LIMIT 1;`,
      [orderId, customerId]
    );

    if (orderRes.rows.length === 0) {
      return NextResponse.json({ error: 'Order not found or unauthorized.' }, { status: 404 });
    }

    const order = orderRes.rows[0];

    if (order.status !== 'ready' && order.status !== 'completed') {
      return NextResponse.json(
        { error: `Order is '${order.status}'. Pickup code is only available when order is ready for pickup.` },
        { status: 400 }
      );
    }

    // Determine deterministic or existing 4-digit code
    // For repeatable OTP generation based on order ID salt so the customer always sees the same code
    const salt = getPickupSalt();
    const hashDigest = crypto.createHmac('sha256', salt).update(order.id).digest('hex');
    // Extract 4-digit numeric code from hash
    const numericPart = parseInt(hashDigest.substring(0, 8), 16) % 10000;
    const otpCode = String(numericPart).padStart(4, '0');

    // Update order with SHA256 hash if not already set
    const computedHash = crypto.createHash('sha256').update(otpCode).digest('hex');
    if (order.pickup_otp_hash !== computedHash) {
      await query(
        `UPDATE public.orders 
         SET pickup_otp_hash = $1, ready_at = COALESCE(ready_at, NOW())
         WHERE id = $2;`,
        [computedHash, orderId]
      );
    }

    // QR Payload format for shop scanner
    const qrPayload = JSON.stringify({
      orderId: order.id,
      shopId: order.shop_id,
      otp: otpCode,
      type: 'EAZYPRINT_PICKUP',
    });

    return NextResponse.json({
      success: true,
      order_id: order.id,
      otp: otpCode,
      qr_payload: qrPayload,
      status: order.status,
    });
  } catch (err: any) {
    console.error('Fetch Pickup Code Error:', err);
    return NextResponse.json({ error: err.message || 'Failed to retrieve pickup code.' }, { status: 500 });
  }
}
