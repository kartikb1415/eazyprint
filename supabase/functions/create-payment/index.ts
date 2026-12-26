import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.117.2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') || '';
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || Deno.env.get('SUPABASE_ANON_KEY') || '';
    const razorpayKeyId = Deno.env.get('RAZORPAY_KEY_ID') || 'rzp_test_eazyprint_demo';
    const razorpayKeySecret = Deno.env.get('RAZORPAY_KEY_SECRET') || '';

    const supabase = createClient(supabaseUrl, supabaseKey);
    const { order_id } = await req.json();

    if (!order_id) {
      return new Response(JSON.stringify({ error: 'order_id is required' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // 1. Fetch order and check status
    const { data: order, error: orderError } = await supabase
      .from('orders')
      .select('*, shops(*)')
      .eq('id', order_id)
      .single();

    if (orderError || !order) {
      return new Response(JSON.stringify({ error: 'Order not found' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (order.status !== 'pending_payment') {
      return new Response(JSON.stringify({ error: `Order is already ${order.status}` }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // 2. Reject if shop closed or not approved
    if (!order.shops?.is_open || order.shops?.status !== 'approved') {
      return new Response(JSON.stringify({ error: 'Shop is currently closed or not approved' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const amountInPaise = Math.round(Number(order.total) * 100);

    // 3. Create Razorpay order via Razorpay API (or test simulation if secret not set)
    let razorpayOrderId = `order_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

    if (razorpayKeySecret && !razorpayKeyId.includes('demo')) {
      const authHeader = 'Basic ' + btoa(`${razorpayKeyId}:${razorpayKeySecret}`);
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

      if (!rzpRes.ok) {
        const errJson = await rzpRes.json();
        throw new Error(errJson.error?.description || 'Razorpay order creation failed');
      }

      const rzpOrder = await rzpRes.json();
      razorpayOrderId = rzpOrder.id;
    }

    // 4. Record payment intent in database
    await supabase.from('payments').insert({
      order_id: order_id,
      razorpay_order_id: razorpayOrderId,
      amount: order.total,
      currency: 'INR',
      status: 'created',
    });

    // Return ONLY public key_id and razorpay_order_id
    return new Response(
      JSON.stringify({
        success: true,
        key_id: razorpayKeyId,
        razorpay_order_id: razorpayOrderId,
        amount: amountInPaise,
        currency: 'INR',
        order_id: order_id,
      }),
      {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err.message || 'Payment initiation failed' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
