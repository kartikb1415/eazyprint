import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import crypto from 'crypto';
import { getSessionFromRequest } from '@/lib/session';

export async function POST(request: Request) {
  try {
    const session = getSessionFromRequest(request);
    if (!session) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
    }

    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, order_id, method = 'upi' } = await request.json();

    if (!order_id || !razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return NextResponse.json(
        { error: 'order_id, razorpay_order_id, razorpay_payment_id, and razorpay_signature are all required.' },
        { status: 400 }
      );
    }

    // Verify order ownership before processing payment
    const checkOrderRes = await query(
      `SELECT id, customer_id, status FROM public.orders WHERE id = $1 LIMIT 1;`,
      [order_id]
    );
    if (checkOrderRes.rows.length === 0) {
      return NextResponse.json({ error: 'Order not found.' }, { status: 404 });
    }
    if (checkOrderRes.rows[0].customer_id !== session.userId) {
      return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
    }

    const keyId = process.env.RAZORPAY_KEY_ID || '';
    const keySecret = process.env.RAZORPAY_KEY_SECRET || '';
    const isLiveKey = keyId.startsWith('rzp_live_');
    const isDemoOrder = String(razorpay_order_id).startsWith('order_demo_');

    // Mandatory HMAC-SHA256 verification for all live keys and real Razorpay orders
    if (isLiveKey || (!isDemoOrder && keySecret)) {
      if (!keySecret) {
        return NextResponse.json(
          { error: 'Server payment secret is not configured.' },
          { status: 500 }
        );
      }

      const generatedSignature = crypto
        .createHmac('sha256', keySecret)
        .update(`${razorpay_order_id}|${razorpay_payment_id}`)
        .digest('hex');

      const sigBuf = Buffer.from(String(razorpay_signature));
      const expBuf = Buffer.from(generatedSignature);
      const isValidSig =
        sigBuf.length === expBuf.length && crypto.timingSafeEqual(sigBuf, expBuf);

      if (!isValidSig) {
        return NextResponse.json({ error: 'Payment signature verification failed.' }, { status: 400 });
      }
    } else if (razorpay_signature !== 'test_verified_signature') {
      return NextResponse.json({ error: 'Invalid test payment signature.' }, { status: 400 });
    }

    const paymentId = razorpay_payment_id;

    // Update payment row
    await query(
      `UPDATE public.payments 
       SET razorpay_payment_id = $1, status = 'captured', method = $2, updated_at = NOW()
       WHERE razorpay_order_id = $3 OR order_id = $4;`,
      [paymentId, method, razorpay_order_id, order_id]
    );

    // Update order status to 'paid'
    const orderRes = await query(
      `UPDATE public.orders 
       SET status = 'paid', updated_at = NOW() 
       WHERE id = $1 
       RETURNING *;`,
      [order_id]
    );

    const order = orderRes.rows[0];

    // Create on-hold transfer to shop
    if (order) {
      const shopTotal = Number(order.total) - Number(order.platform_fee);
      const payRecordRes = await query(
        `SELECT id FROM public.payments WHERE order_id = $1 LIMIT 1;`,
        [order_id]
      );
      const internalPaymentId = payRecordRes.rows[0]?.id || `pay_ref_${Date.now()}`;

      await query(
        `INSERT INTO public.transfers (payment_id, shop_id, amount, status, created_at)
         VALUES ($1, $2, $3, 'on_hold', NOW())
         ON CONFLICT DO NOTHING;`,
        [internalPaymentId, order.shop_id, shopTotal]
      );
    }

    return NextResponse.json({
      success: true,
      message: 'Payment captured and verified.',
      order_id,
      status: 'paid',
    });
  } catch (err: any) {
    console.error('Verify Payment Error:', err);
    return NextResponse.json({ error: err.message || 'Payment verification failed' }, { status: 500 });
  }
}
