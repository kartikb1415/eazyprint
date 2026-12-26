import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import crypto from 'crypto';
import { getSessionFromRequest, verifyShopOwnership } from '@/lib/session';

export async function POST(request: Request) {
  try {
    const session = getSessionFromRequest(request);
    if (!session) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
    }

    const { orderId, otp, shopId } = await request.json();

    if (!orderId || !otp || !shopId) {
      return NextResponse.json(
        { error: 'orderId, otp, and shopId are required.' },
        { status: 400 }
      );
    }

    const authCheck = await verifyShopOwnership(session, shopId, query);
    if (!authCheck.authorized) {
      return NextResponse.json({ error: authCheck.error }, { status: authCheck.status || 403 });
    }

    const cleanOtp = String(otp).trim();
    if (!/^\d{4}$/.test(cleanOtp)) {
      return NextResponse.json(
        { error: 'Pickup OTP must be exactly 4 digits.' },
        { status: 400 }
      );
    }

    // Try calling the stored procedure first
    try {
      const procRes = await query(
        `SELECT public.verify_pickup_otp($1, $2, $3) AS result;`,
        [orderId, cleanOtp, shopId]
      );
      if (procRes.rows[0]?.result) {
        const result = procRes.rows[0].result;
        if (!result.success) {
          return NextResponse.json(result, { status: 400 });
        }
        return NextResponse.json(result, { status: 200 });
      }
    } catch (dbProcErr) {
      console.warn('Stored procedure fallback to direct query:', dbProcErr);
    }

    // Fallback direct logic
    const orderRes = await query(
      `SELECT * FROM public.orders WHERE id = $1 LIMIT 1;`,
      [orderId]
    );

    if (orderRes.rows.length === 0) {
      return NextResponse.json({ success: false, error: 'Order not found.' }, { status: 404 });
    }

    const order = orderRes.rows[0];

    if (order.shop_id !== shopId) {
      return NextResponse.json({ success: false, error: 'Order does not belong to this shop.' }, { status: 403 });
    }

    if (order.status !== 'ready') {
      return NextResponse.json(
        { success: false, error: `Order is '${order.status}', only 'ready' orders can be verified for pickup.` },
        { status: 400 }
      );
    }

    // Check lockout
    if (order.pickup_locked_until && new Date(order.pickup_locked_until) > new Date()) {
      return NextResponse.json(
        {
          success: false,
          error: 'LOCKED_OUT',
          message: 'Too many failed attempts. Verification locked for 10 minutes.',
          locked_until: order.pickup_locked_until,
        },
        { status: 429 }
      );
    }

    const inputHash = crypto.createHash('sha256').update(cleanOtp).digest('hex');

    if (order.pickup_otp_hash === inputHash) {
      // Success
      await query(
        `UPDATE public.orders
         SET status = 'completed',
             completed_at = NOW(),
             pickup_otp_attempts = 0,
             pickup_locked_until = NULL,
             updated_at = NOW()
         WHERE id = $1;`,
        [orderId]
      );

      // Release transfer to shopkeeper
      await query(
        `UPDATE public.transfers
         SET status = 'released', released_at = NOW()
         WHERE payment_id IN (SELECT id FROM public.payments WHERE order_id = $1);`,
        [orderId]
      );

      // Add customer notification
      await query(
        `INSERT INTO public.notifications (user_id, order_id, type, title, body, created_at)
         VALUES ($1, $2, 'order_status', 'Order Picked Up & Completed', 'Your print order has been handed over. Thank you for using EazyPrint!', NOW());`,
        [order.customer_id, orderId]
      );

      return NextResponse.json({
        success: true,
        order_id: orderId,
        status: 'completed',
        message: 'Pickup OTP verified successfully. Order completed and transfer released.',
      });
    } else {
      const attempts = (order.pickup_otp_attempts || 0) + 1;
      const isLocked = attempts >= 5;

      await query(
        `UPDATE public.orders
         SET pickup_otp_attempts = $1,
             pickup_locked_until = CASE WHEN $2 THEN NOW() + INTERVAL '10 minutes' ELSE NULL END,
             updated_at = NOW()
         WHERE id = $3;`,
        [attempts, isLocked, orderId]
      );

      if (isLocked) {
        return NextResponse.json(
          {
            success: false,
            error: 'MAX_ATTEMPTS_EXCEEDED',
            message: 'Wrong pickup OTP entered 5 times. Verification locked for 10 minutes.',
          },
          { status: 429 }
        );
      }

      return NextResponse.json(
        {
          success: false,
          error: 'INVALID_OTP',
          message: 'Invalid pickup OTP. Please ask the customer to check their screen.',
          attempts_left: 5 - attempts,
        },
        { status: 400 }
      );
    }
  } catch (err: any) {
    console.error('Verify Pickup OTP Error:', err);
    return NextResponse.json({ error: err.message || 'Verification failed.' }, { status: 500 });
  }
}
