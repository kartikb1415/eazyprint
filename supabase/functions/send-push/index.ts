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
    const fcmServerKey = Deno.env.get('FCM_SERVER_KEY') || '';

    const supabase = createClient(supabaseUrl, supabaseKey);
    const { user_id, order_id, title, body, data } = await req.json();

    if (!user_id || !title || !body) {
      return new Response(JSON.stringify({ error: 'user_id, title, and body are required' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // 1. Fetch user device tokens
    const { data: tokens, error: tokenError } = await supabase
      .from('device_tokens')
      .select('fcm_token, platform')
      .eq('user_id', user_id);

    if (tokenError) throw tokenError;

    // 2. Also record in in-app notifications table
    await supabase.from('notifications').insert({
      user_id,
      order_id: order_id || null,
      type: data?.type || 'order_status',
      title,
      body,
    });

    if (!tokens || tokens.length === 0) {
      return new Response(
        JSON.stringify({ success: true, message: 'In-app notification saved. No FCM device tokens registered.' }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // 3. Send to FCM (Safe payload: no sensitive filenames or documents)
    let pushResults = [];
    if (fcmServerKey) {
      for (const tok of tokens) {
        try {
          const res = await fetch('https://fcm.googleapis.com/fcm/send', {
            method: 'POST',
            headers: {
              'Authorization': `key=${fcmServerKey}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              to: tok.fcm_token,
              priority: 'high',
              notification: {
                title,
                body,
                sound: data?.sound || 'alarm.wav',
                android_channel_id: 'eazyprint_orders_channel',
              },
              data: {
                order_id: order_id || '',
                type: data?.type || 'order_status',
              },
            }),
          });
          const json = await res.json();
          pushResults.push({ token: tok.fcm_token, status: json });

          // If token is invalid / unregistered, purge from database
          if (json.results && json.results[0]?.error === 'NotRegistered') {
            await supabase.from('device_tokens').delete().eq('fcm_token', tok.fcm_token);
          }
        } catch (fcmErr) {
          console.warn('FCM dispatch failure for token:', tok.fcm_token, fcmErr);
        }
      }
    }

    return new Response(
      JSON.stringify({
        success: true,
        sent_to_tokens: tokens.length,
        results: pushResults,
      }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
