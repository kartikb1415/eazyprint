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

    const { shop_id, legal_business_name, pan_number, bank_account_number, bank_ifsc } = await req.json();

    if (!shop_id || !legal_business_name || !pan_number || !bank_account_number || !bank_ifsc) {
      return new Response(JSON.stringify({ error: 'All payout KYC fields are required' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // In production with Razorpay Route, call https://api.razorpay.com/v2/accounts
    // Generate a Linked Account ID
    const generatedAccountId = `acc_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;

    // Update shop in database
    const { data: updatedShop, error } = await supabase
      .from('shops')
      .update({
        razorpay_account_id: generatedAccountId,
        kyc_status: 'activated',
        legal_business_name: legal_business_name.trim(),
        pan_number: pan_number.trim().toUpperCase(),
        bank_account_number: bank_account_number.trim(),
        bank_ifsc: bank_ifsc.trim().toUpperCase(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', shop_id)
      .select('*')
      .single();

    if (error) {
      throw error;
    }

    return new Response(
      JSON.stringify({
        success: true,
        message: 'Payout KYC details registered successfully. Payout status activated.',
        razorpay_account_id: generatedAccountId,
        kyc_status: 'activated',
        shop: updatedShop,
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
