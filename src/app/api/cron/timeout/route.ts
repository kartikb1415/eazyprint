import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { isCronAuthorized } from '@/lib/session';

export async function GET(request: Request) {
  if (!isCronAuthorized(request)) {
    return NextResponse.json({ error: 'Unauthorized cron invocation.' }, { status: 401 });
  }
  try {
    // 1. Auto-cancel orders unpaid for 30 minutes
    const cancelRes = await query(
      `UPDATE public.orders
       SET status = 'cancelled', updated_at = NOW()
       WHERE status = 'pending_payment' AND created_at < NOW() - INTERVAL '30 minutes'
       RETURNING id;`
    );

    // 2. Auto-reject paid orders not accepted within 10 minutes
    const unacceptedRes = await query(
      `SELECT o.id, o.total, p.id as payment_id, p.amount
       FROM public.orders o
       JOIN public.payments p ON p.order_id = o.id AND p.status = 'captured'
       WHERE o.status = 'paid' AND o.created_at < NOW() - INTERVAL '10 minutes';`
    );

    let refundedCount = 0;
    for (const ord of unacceptedRes.rows) {
      await query(
        `UPDATE public.orders SET status = 'rejected', updated_at = NOW() WHERE id = $1;`,
        [ord.id]
      );

      await query(
        `INSERT INTO public.refunds (payment_id, order_id, razorpay_refund_id, amount, reason, status, created_at)
         VALUES ($1, $2, $3, $4, 'Auto-refund: Shop did not accept order within 10 minutes', 'initiated', NOW());`,
        [ord.payment_id, ord.id, `rfnd_auto_${Date.now()}`, ord.amount]
      );

      await query(
        `UPDATE public.transfers SET status = 'reversed' WHERE payment_id = $1;`,
        [ord.payment_id]
      );

      refundedCount++;
    }

    return NextResponse.json({
      success: true,
      cancelled_unpaid_count: cancelRes.rowCount,
      auto_refunded_count: refundedCount,
    });
  } catch (err: any) {
    console.error('Timeout Cron Job Error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
