import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import crypto from 'crypto';

export async function POST(request: Request) {
  try {
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
    const signature = request.headers.get('x-razorpay-signature');
    const rawBody = await request.text();

    // 1. Verify HMAC-SHA256 signature (mandatory)
    if (!webhookSecret) {
      return NextResponse.json({ error: 'Webhook secret not configured on server' }, { status: 500 });
    }

    if (!signature) {
      return NextResponse.json({ error: 'Missing x-razorpay-signature header' }, { status: 400 });
    }

    const expectedSignature = crypto
      .createHmac('sha256', webhookSecret)
      .update(rawBody)
      .digest('hex');

    const sigBuf = Buffer.from(signature);
    const expBuf = Buffer.from(expectedSignature);
    const isMatch = sigBuf.length === expBuf.length && crypto.timingSafeEqual(sigBuf, expBuf);

    if (!isMatch) {
      console.warn('Webhook signature mismatch');
      return NextResponse.json({ error: 'Invalid webhook signature' }, { status: 401 });
    }

    const event = JSON.parse(rawBody);
    const eventId = event.event_id || event.id || `evt_${Date.now()}`;
    const eventType = event.event;

    // 2. Idempotency Check: Don't double-process the same event
    const existingCheck = await query(
      `SELECT event_id FROM public.webhook_events WHERE event_id = $1 LIMIT 1;`,
      [eventId]
    );

    if (existingCheck.rows.length > 0) {
      return NextResponse.json({ message: 'Event already processed' }, { status: 200 });
    }

    // Save event to webhook_events log
    await query(
      `INSERT INTO public.webhook_events (event_id, type, payload, processed_at)
       VALUES ($1, $2, $3::jsonb, NOW())
       ON CONFLICT DO NOTHING;`,
      [eventId, eventType, JSON.stringify(event)]
    );

    // 3. Process Event Types
    if (eventType === 'payment.captured') {
      const paymentEntity = event.payload.payment.entity;
      const rzpOrderId = paymentEntity.order_id;
      const rzpPaymentId = paymentEntity.id;
      const method = paymentEntity.method;

      // Update payment record in database
      const updatePayRes = await query(
        `UPDATE public.payments 
         SET razorpay_payment_id = $1, status = 'captured', method = $2, updated_at = NOW()
         WHERE razorpay_order_id = $3
         RETURNING order_id;`,
        [rzpPaymentId, method, rzpOrderId]
      );

      const orderId = updatePayRes.rows[0]?.order_id;

      if (orderId) {
        // Mark order as paid
        const orderRes = await query(
          `UPDATE public.orders 
           SET status = 'paid', updated_at = NOW() 
           WHERE id = $1 
           RETURNING *;`,
          [orderId]
        );

        const order = orderRes.rows[0];

        // Create on-hold transfer for shop
        if (order) {
          const shopTotal = Number(order.total) - Number(order.platform_fee || 0);
          const payRes = await query(
            `SELECT id FROM public.payments WHERE order_id = $1 LIMIT 1;`,
            [orderId]
          );
          const internalPayId = payRes.rows[0]?.id || `pay_wh_${Date.now()}`;

          await query(
            `INSERT INTO public.transfers (payment_id, shop_id, amount, status, created_at)
             VALUES ($1, $2, $3, 'on_hold', NOW())
             ON CONFLICT DO NOTHING;`,
            [internalPayId, order.shop_id, shopTotal]
          );
        }
      }
    } else if (eventType === 'payment.failed') {
      const paymentEntity = event.payload.payment.entity;
      const rzpOrderId = paymentEntity.order_id;
      const reason = paymentEntity.error_description || 'Payment failed';

      await query(
        `UPDATE public.payments 
         SET status = 'failed', failure_reason = $1, updated_at = NOW()
         WHERE razorpay_order_id = $2;`,
        [reason, rzpOrderId]
      );
    } else if (eventType === 'refund.processed') {
      const refundEntity = event.payload.refund.entity;
      await query(
        `UPDATE public.refunds 
         SET status = 'processed'
         WHERE razorpay_refund_id = $1;`,
        [refundEntity.id]
      );
    }

    return NextResponse.json({ success: true, processed: eventType }, { status: 200 });
  } catch (err: any) {
    console.error('Webhook processing error:', err);
    return NextResponse.json({ error: err.message || 'Webhook processing failed' }, { status: 500 });
  }
}
