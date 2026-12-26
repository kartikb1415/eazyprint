import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { getSessionFromRequest, getPickupSalt } from '@/lib/session';

export async function GET(request: Request) {
  try {
    const session = getSessionFromRequest(request);
    if (!session) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const customerId = searchParams.get('customerId') || session.userId;
    const orderId = searchParams.get('orderId');

    if (orderId) {
      // Fetch specific order with files and extras
      const orderRes = await query(
        `SELECT o.*, s.name as shop_name, s.address as shop_address, s.phone as shop_phone, s.owner_id as shop_owner_id
         FROM public.orders o
         JOIN public.shops s ON s.id = o.shop_id
         WHERE o.id = $1 LIMIT 1;`,
        [orderId]
      );

      if (orderRes.rows.length === 0) {
        return NextResponse.json({ error: 'Order not found.' }, { status: 404 });
      }

      const order = orderRes.rows[0];

      if (order.customer_id !== session.userId && order.shop_owner_id !== session.userId) {
        return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
      }

      const filesRes = await query(
        `SELECT * FROM public.order_files WHERE order_id = $1 ORDER BY created_at ASC;`,
        [orderId]
      );
      const extrasRes = await query(
        `SELECT oe.*, sp.label 
         FROM public.order_extras oe
         LEFT JOIN public.shop_prices sp ON sp.shop_id = $2 AND sp.item_key = oe.item_key
         WHERE oe.order_id = $1;`,
        [orderId, order.shop_id]
      );

      order.files = filesRes.rows;
      order.extras = extrasRes.rows;

      return NextResponse.json({ success: true, order });
    }

    if (customerId !== session.userId) {
      return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
    }

    let ordersRows: any[] = [];
    try {
      // List all orders for this customer
      const ordersRes = await query(
        `SELECT o.*, s.name as shop_name, s.address as shop_address, s.phone as shop_phone,
                COUNT(f.id)::INT as files_count,
                r.rating as review_rating, r.comment as review_comment
         FROM public.orders o
         JOIN public.shops s ON s.id = o.shop_id
         LEFT JOIN public.order_files f ON f.order_id = o.id
         LEFT JOIN public.reviews r ON r.order_id = o.id
         WHERE o.customer_id = $1
         GROUP BY o.id, s.name, s.address, s.phone, r.rating, r.comment
         ORDER BY o.created_at DESC;`,
        [customerId]
      );
      ordersRows = ordersRes.rows;
    } catch (dbErr) {
      console.warn('Database unavailable in customer orders GET, returning empty orders list:', dbErr);
      return NextResponse.json({ success: true, count: 0, orders: [] });
    }

    const crypto = await import('crypto');
    const salt = getPickupSalt();
    const orders = ordersRows.map((ord: any) => {
      if (ord.status === 'ready' || ord.status === 'completed') {
        const hashDigest = crypto.createHmac('sha256', salt).update(ord.id).digest('hex');
        ord.pickup_otp = String(parseInt(hashDigest.substring(0, 8), 16) % 10000).padStart(4, '0');
      }
      return ord;
    });

    return NextResponse.json({ success: true, orders });
  } catch (error: any) {
    console.error('Fetch Orders Error:', error);
    return NextResponse.json({ error: error.message || 'Failed to fetch orders.' }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const session = getSessionFromRequest(request);
    if (!session) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
    }

    const { orderId, action } = await request.json();

    if (!orderId) {
      return NextResponse.json({ error: 'orderId is required.' }, { status: 400 });
    }

    if (action === 'cancel') {
      // Allow cancelling orders that are still pending_payment
      const checkRes = await query(
        `SELECT id, status, customer_id FROM public.orders WHERE id = $1 LIMIT 1;`,
        [orderId]
      );

      if (checkRes.rows.length === 0) {
        return NextResponse.json({ error: 'Order not found.' }, { status: 404 });
      }

      const order = checkRes.rows[0];

      if (order.status !== 'pending_payment') {
        return NextResponse.json(
          { error: `Cannot cancel order with status '${order.status}'. Only pending payment orders can be cancelled.` },
          { status: 400 }
        );
      }

      if (order.customer_id !== session.userId) {
        return NextResponse.json({ error: 'Unauthorized to cancel this order.' }, { status: 403 });
      }

      const updateRes = await query(
        `UPDATE public.orders SET status = 'cancelled', updated_at = NOW() WHERE id = $1 RETURNING *;`,
        [orderId]
      );

      return NextResponse.json({ success: true, order: updateRes.rows[0] });
    }

    return NextResponse.json({ error: 'Invalid action.' }, { status: 400 });
  } catch (error: any) {
    console.error('Update Order Error:', error);
    return NextResponse.json({ error: error.message || 'Failed to update order.' }, { status: 500 });
  }
}
