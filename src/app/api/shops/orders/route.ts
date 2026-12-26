import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { getSessionFromRequest, verifyShopOwnership, getPickupSalt } from '@/lib/session';

export async function GET(request: Request) {
  try {
    const session = getSessionFromRequest(request);
    if (!session) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const shopId = searchParams.get('shopId');

    if (!shopId) {
      return NextResponse.json({ error: 'shopId is required' }, { status: 400 });
    }

    const authCheck = await verifyShopOwnership(session, shopId, query);
    if (!authCheck.authorized) {
      return NextResponse.json({ error: authCheck.error }, { status: authCheck.status || 403 });
    }

    try {
      // Fetch all orders for this shop (paid or later first)
      const ordersRes = await query(
        `SELECT o.*, 
                p.full_name as customer_name, p.phone as customer_phone
         FROM public.orders o
         LEFT JOIN public.profiles p ON p.id::text = o.customer_id OR p.phone = o.customer_id
         WHERE o.shop_id = $1
         ORDER BY 
           CASE WHEN o.status = 'paid' THEN 1
                WHEN o.status = 'accepted' THEN 2
                WHEN o.status = 'printing' THEN 3
                WHEN o.status = 'ready' THEN 4
                ELSE 5 END ASC,
           o.created_at DESC;`,
        [shopId]
      );

      const orders = ordersRes.rows;

      // Attach files and extras to each order
      for (const ord of orders) {
        const filesRes = await query(
          `SELECT * FROM public.order_files WHERE order_id = $1 ORDER BY created_at ASC;`,
          [ord.id]
        );
        const extrasRes = await query(
          `SELECT oe.*, sp.label 
           FROM public.order_extras oe
           LEFT JOIN public.shop_prices sp ON sp.shop_id = $2 AND sp.item_key = oe.item_key
           WHERE oe.order_id = $1;`,
          [ord.id, ord.shop_id]
        );
        ord.files = filesRes.rows;
        ord.extras = extrasRes.rows;
      }

      return NextResponse.json({ success: true, orders });
    } catch (dbErr) {
      console.warn('Database unavailable in shop orders GET, returning empty orders list:', dbErr);
      return NextResponse.json({ success: true, orders: [] });
    }
  } catch (err: any) {
    console.error('Fetch Shop Orders Error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const session = getSessionFromRequest(request);
    if (!session) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
    }

    const { orderId, shopId, newStatus, rejectionReason, estimatedMinutes } = await request.json();

    if (!orderId || !newStatus) {
      return NextResponse.json({ error: 'orderId and newStatus are required' }, { status: 400 });
    }

    if (shopId) {
      const authCheck = await verifyShopOwnership(session, shopId, query);
      if (!authCheck.authorized) {
        return NextResponse.json({ error: authCheck.error }, { status: authCheck.status || 403 });
      }
    } else if (session.role !== 'shop_owner') {
      return NextResponse.json({ error: 'Shop owner role required.' }, { status: 403 });
    }

    // Call stored procedure transition_order_status
    await query(
      `SELECT public.transition_order_status($1, $2::order_status, $3) AS result;`,
      [orderId, newStatus, shopId || null]
    );

    // If accepted and estimatedMinutes passed, store estimated_ready_at
    if (newStatus === 'accepted' && estimatedMinutes) {
      const minutes = parseInt(String(estimatedMinutes), 10) || 15;
      await query(
        `UPDATE public.orders 
         SET estimated_ready_at = NOW() + ($1 || ' minutes')::interval 
         WHERE id = $2;`,
        [minutes, orderId]
      );
    }

    // If marked ready, set ready_at and generate pickup OTP hash
    if (newStatus === 'ready') {
      const crypto = await import('crypto');
      const salt = getPickupSalt();
      const hashDigest = crypto.createHmac('sha256', salt).update(orderId).digest('hex');
      const otpCode = String(parseInt(hashDigest.substring(0, 8), 16) % 10000).padStart(4, '0');
      const otpHash = crypto.createHash('sha256').update(otpCode).digest('hex');

      await query(
        `UPDATE public.orders 
         SET ready_at = NOW(), pickup_otp_hash = $1, pickup_otp_attempts = 0, pickup_locked_until = NULL 
         WHERE id = $2;`,
        [otpHash, orderId]
      );
    }

    // If rejected, process refund automatically
    if (newStatus === 'rejected') {
      const payRes = await query(
        `SELECT * FROM public.payments WHERE order_id = $1 AND status = 'captured' LIMIT 1;`,
        [orderId]
      );

      if (payRes.rows.length > 0) {
        const payment = payRes.rows[0];
        const refundId = `rfnd_${Date.now()}`;

        await query(
          `INSERT INTO public.refunds (payment_id, order_id, razorpay_refund_id, amount, reason, status, created_at)
           VALUES ($1, $2, $3, $4, $5, 'initiated', NOW());`,
          [payment.id, orderId, refundId, payment.amount, rejectionReason || 'Order rejected by shop owner']
        );

        await query(
          `UPDATE public.transfers SET status = 'reversed' WHERE payment_id = $1;`,
          [payment.id]
        );
      }
    }

    return NextResponse.json({
      success: true,
      orderId,
      newStatus,
    });
  } catch (err: any) {
    console.error('Update Shop Order Status Error:', err);
    return NextResponse.json({ error: err.message || 'Status transition failed' }, { status: 400 });
  }
}
