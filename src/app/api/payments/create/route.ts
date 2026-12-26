import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { getSessionFromRequest } from '@/lib/session';

export async function POST(request: Request) {
  try {
    const session = getSessionFromRequest(request);
    if (!session) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
    }

    const { order_id } = await request.json();

    if (!order_id) {
      return NextResponse.json({ error: 'order_id is required' }, { status: 400 });
    }

    // 1. Fetch order and check status
    const orderRes = await query(
      `SELECT o.*, s.name as shop_name, s.is_open, s.status as shop_status
       FROM public.orders o
       JOIN public.shops s ON s.id = o.shop_id
       WHERE o.id = $1 LIMIT 1;`,
      [order_id]
    );

    if (orderRes.rows.length === 0) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }

    const order = orderRes.rows[0];

    if (order.customer_id !== session.userId) {
      return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
    }

    if (order.status !== 'pending_payment') {
      return NextResponse.json({ error: `Order is already ${order.status}` }, { status: 400 });
    }

    if (!order.is_open || order.shop_status !== 'approved') {
      return NextResponse.json({ error: 'Shop is currently closed or not approved for orders.' }, { status: 400 });
    }

    const amountInPaise = Math.round(Number(order.total) * 100);
    const razorpayKeyId = process.env.RAZORPAY_KEY_ID || 'rzp_test_eazyprint_demo';
    const razorpayKeySecret = process.env.RAZORPAY_KEY_SECRET;

    // 2. Generate Razorpay Order
    let razorpayOrderId = `order_demo_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    let isDemoOrder = true;

    if (razorpayKeySecret && !razorpayKeyId.includes('demo')) {
      try {
        const authHeader = 'Basic ' + Buffer.from(`${razorpayKeyId}:${razorpayKeySecret}`).toString('base64');
        const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
          method: 'POST',
          headers: {
            'Authorization': authHeader,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            amount: amountInPaise,
            currency: 'INR',
            receipt: order_id,
            notes: {
              shop_id: order.shop_id,
              customer_id: order.customer_id,
            },
          }),
        });

        if (rzpRes.ok) {
          const rzpData = await rzpRes.json();
          razorpayOrderId = rzpData.id;
          isDemoOrder = false;
        }
      } catch (rzpErr) {
        console.warn('Razorpay API unreachable, using local demo order ID:', rzpErr);
      }
    }

    // 3. Record in payments table
    await query(
      `INSERT INTO public.payments (order_id, razorpay_order_id, amount, currency, status, created_at, updated_at)
       VALUES ($1, $2, $3, 'INR', 'created', NOW(), NOW())
       ON CONFLICT DO NOTHING;`,
      [order_id, razorpayOrderId, order.total]
    );

    return NextResponse.json({
      success: true,
      key_id: razorpayKeyId,
      razorpay_order_id: razorpayOrderId,
      is_demo: isDemoOrder,
      amount: amountInPaise,
      currency: 'INR',
      order_id,
      shop_name: order.shop_name,
    });
  } catch (err: any) {
    console.error('Create Payment Error:', err);
    return NextResponse.json({ error: err.message || 'Payment initiation failed' }, { status: 500 });
  }
}
