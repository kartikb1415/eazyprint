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
    const supabase = createClient(supabaseUrl, supabaseKey);

    const { order_id, new_status, shop_id, rejection_reason } = await req.json();

    if (!order_id || !new_status) {
      return new Response(JSON.stringify({ error: 'order_id and new_status are required' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Call stored procedure: transition_order_status
    const { data: transitionRes, error: transitionError } = await supabase.rpc('transition_order_status', {
      p_order_id: order_id,
      p_new_status: new_status,
      p_shop_id: shop_id || null,
    });

    if (transitionError) {
      return new Response(JSON.stringify({ error: transitionError.message }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // If order was rejected by shop, trigger auto-refund
    if (new_status === 'rejected') {
      const { data: payment } = await supabase
        .from('payments')
        .select('*')
        .eq('order_id', order_id)
        .eq('status', 'captured')
        .single();

      if (payment) {
        await supabase.from('refunds').insert({
          payment_id: payment.id,
          order_id: order_id,
          razorpay_refund_id: `rfnd_${Date.now()}`,
          amount: payment.amount,
          reason: rejection_reason || 'Order rejected by print shop',
          status: 'initiated',
        });

        // Cancel on-hold transfer
        await supabase
          .from('transfers')
          .update({ status: 'reversed' })
          .eq('payment_id', payment.id);
      }
    }

    return new Response(JSON.stringify({ success: true, new_status }), {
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
