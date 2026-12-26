import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.117.2';
import { crypto } from 'https://deno.land/std@0.177.0/crypto/mod.ts';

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
    const supabase = createClient(supabaseUrl, supabaseKey);

    const { order_id, otp, shop_id } = await req.json();

    if (!order_id || !otp || !shop_id) {
      return new Response(JSON.stringify({ error: 'order_id, otp, and shop_id are required' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { data: order, error: orderErr } = await supabase
      .from('orders')
      .select('*')
      .eq('id', order_id)
      .single();

    if (orderErr || !order) {
      return new Response(JSON.stringify({ error: 'Order not found' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (order.shop_id !== shop_id) {
      return new Response(JSON.stringify({ error: 'Unauthorized shop' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (order.status !== 'ready') {
      return new Response(JSON.stringify({ error: `Order status is ${order.status}. Only ready orders can be verified.` }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Check lockout
    if (order.pickup_locked_until && new Date(order.pickup_locked_until) > new Date()) {
      return new Response(
        JSON.stringify({
          error: 'LOCKED_OUT',
          message: 'Too many failed attempts. Verification locked for 10 minutes.',
          locked_until: order.pickup_locked_until,
        }),
        { status: 429, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Hash candidate OTP
    const encoder = new TextEncoder();
    const data = encoder.encode(String(otp).trim());
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const candidateHash = Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');

    if (order.pickup_otp_hash === candidateHash) {
      // Completed successfully
      await supabase
        .from('orders')
        .update({
          status: 'completed',
          completed_at: new Date().toISOString(),
          pickup_otp_attempts: 0,
          pickup_locked_until: null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', order_id);

      // Release transfer to shop
      await supabase
        .from('transfers')
        .update({ status: 'released', released_at: new Date().toISOString() })
        .eq('order_id', order_id);

      return new Response(
        JSON.stringify({
          success: true,
          status: 'completed',
          message: 'Pickup OTP verified! Order completed and transfer released.',
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    } else {
      const attempts = (order.pickup_otp_attempts || 0) + 1;
      const isLocked = attempts >= 5;

      const lockDate = isLocked ? new Date(Date.now() + 10 * 60 * 1000).toISOString() : null;

      await supabase
        .from('orders')
        .update({
          pickup_otp_attempts: attempts,
          pickup_locked_until: lockDate,
          updated_at: new Date().toISOString(),
        })
        .eq('id', order_id);

      return new Response(
        JSON.stringify({
          success: false,
          error: isLocked ? 'MAX_ATTEMPTS_EXCEEDED' : 'INVALID_OTP',
          attempts_left: Math.max(0, 5 - attempts),
          locked: isLocked,
        }),
        { status: isLocked ? 429 : 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
