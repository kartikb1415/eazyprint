import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.117.2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (_req) => {
  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') || '';
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || Deno.env.get('SUPABASE_ANON_KEY') || '';
    const supabase = createClient(supabaseUrl, supabaseKey);

    const now = new Date();

    // 1. Auto-cancel orders unpaid for 30 minutes
    const thirtyMinsAgo = new Date(now.getTime() - 30 * 60 * 1000).toISOString();
    const { data: expiredUnpaid } = await supabase
      .from('orders')
      .update({ status: 'cancelled', updated_at: now.toISOString() })
      .eq('status', 'pending_payment')
      .lt('created_at', thirtyMinsAgo)
      .select('id');

    // 2. Auto-reject & refund paid orders not accepted within 10 minutes
    const tenMinsAgo = new Date(now.getTime() - 10 * 60 * 1000).toISOString();
    const { data: unacceptedPaid } = await supabase
      .from('orders')
      .select('*, payments(*)')
      .eq('status', 'paid')
      .lt('created_at', tenMinsAgo);

    let refundedCount = 0;
    if (unacceptedPaid && unacceptedPaid.length > 0) {
      for (const ord of unacceptedPaid) {
        await supabase
          .from('orders')
          .update({ status: 'rejected', updated_at: now.toISOString() })
          .eq('id', ord.id);

        const payment = ord.payments?.[0];
        if (payment) {
          await supabase.from('refunds').insert({
            payment_id: payment.id,
            order_id: ord.id,
            razorpay_refund_id: `rfnd_auto_${Date.now()}`,
            amount: payment.amount,
            reason: 'Auto-cancelled: Shop did not accept within 10 minutes',
            status: 'initiated',
          });

          await supabase
            .from('transfers')
            .update({ status: 'reversed' })
            .eq('payment_id', payment.id);

          refundedCount++;
        }
      }
    }

    return new Response(
      JSON.stringify({
        success: true,
        cancelled_unpaid_count: expiredUnpaid?.length || 0,
        auto_refunded_count: refundedCount,
      }),
      {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
