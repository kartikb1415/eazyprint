import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.117.2';
import { crypto } from 'https://deno.land/std@0.177.0/crypto/mod.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-razorpay-signature',
};

async function verifyHmac(secret: string, bodyText: string, signature: string): Promise<boolean> {
  if (!secret) return true; // dev bypass if webhook secret not configured
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signatureBytes = await crypto.subtle.sign('HMAC', key, encoder.encode(bodyText));
  const expectedHex = Array.from(new Uint8Array(signatureBytes))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return expectedHex === signature;
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') || '';
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || Deno.env.get('SUPABASE_ANON_KEY') || '';
    const webhookSecret = Deno.env.get('RAZORPAY_WEBHOOK_SECRET') || '';

    const supabase = createClient(supabaseUrl, supabaseKey);

    const signature = req.headers.get('x-razorpay-signature') || '';
    const bodyText = await req.text();

    // 1. Verify Webhook Signature
    const isValid = await verifyHmac(webhookSecret, bodyText, signature);
    if (!isValid) {
      return new Response(JSON.stringify({ error: 'Invalid webhook signature' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const event = JSON.parse(bodyText);
    const eventId = event.event_id || event.id || `evt_${Date.now()}`;
    const eventType = event.event;

    // 2. Idempotency Check: Don't double-process the same event
    const { data: existingEvent } = await supabase
      .from('webhook_events')
      .select('event_id')
      .eq('event_id', eventId)
      .single();

    if (existingEvent) {
      return new Response(JSON.stringify({ message: 'Event already processed' }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Save webhook event log
    await supabase.from('webhook_events').insert({
      event_id: eventId,
      type: eventType,
      payload: event,
    });

    // 3. Process Events
    if (eventType === 'payment.captured') {
      const paymentEntity = event.payload.payment.entity;
      const rzpOrderId = paymentEntity.order_id;
      const rzpPaymentId = paymentEntity.id;
      const method = paymentEntity.method;

      // Update payment row
      const { data: payment } = await supabase
        .from('payments')
        .update({
          razorpay_payment_id: rzpPaymentId,
          status: 'captured',
          method: method,
          updated_at: new Date().toISOString(),
        })
        .eq('razorpay_order_id', rzpOrderId)
        .select('*, orders(*, shops(*))')
        .single();

      if (payment && payment.order_id) {
        // Mark order as paid
        await supabase
          .from('orders')
          .update({ status: 'paid', updated_at: new Date().toISOString() })
          .eq('id', payment.order_id);

        // Create on-hold transfer for shop
        const shopTotal = Number(payment.orders.total) - Number(payment.orders.platform_fee);
        await supabase.from('transfers').insert({
          payment_id: payment.id,
          shop_id: payment.orders.shop_id,
          amount: shopTotal,
          status: 'on_hold',
        });
      }
    } else if (eventType === 'payment.failed') {
      const paymentEntity = event.payload.payment.entity;
      const rzpOrderId = paymentEntity.order_id;
      const reason = paymentEntity.error_description || 'Payment declined by user bank';

      await supabase
        .from('payments')
        .update({
          status: 'failed',
          failure_reason: reason,
          updated_at: new Date().toISOString(),
        })
        .eq('razorpay_order_id', rzpOrderId);
    } else if (eventType === 'refund.processed') {
      const refundEntity = event.payload.refund.entity;
      await supabase
        .from('refunds')
        .update({ status: 'processed' })
        .eq('razorpay_refund_id', refundEntity.id);
    }

    return new Response(JSON.stringify({ success: true, processed: eventType }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
