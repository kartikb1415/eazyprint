import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { supabase } from '@/lib/supabase';

export async function POST(request: Request) {
  try {
    const { userId, orderId, title, body, sound = 'alarm.wav', data = {} } = await request.json();

    if (!userId || !title || !body) {
      return NextResponse.json({ error: 'userId, title, and body are required' }, { status: 400 });
    }

    // 1. Fetch registered tokens
    let tokens: { fcm_token: string; platform: string }[] = [];

    if (process.env.DATABASE_URL) {
      try {
        const res = await query(
          `SELECT fcm_token, platform FROM public.device_tokens WHERE user_id = $1;`,
          [userId]
        );
        tokens = res.rows;
      } catch (dbErr) {
        console.warn('Direct PG query failed, trying Supabase client:', dbErr);
      }
    }

    if (tokens.length === 0 && supabase) {
      const { data: supaTokens } = await supabase
        .from('device_tokens')
        .select('fcm_token, platform')
        .eq('user_id', userId);
      if (supaTokens) tokens = supaTokens;
    }

    // 2. Also insert into notifications table
    if (process.env.DATABASE_URL) {
      try {
        await query(
          `INSERT INTO public.notifications (user_id, order_id, type, title, body)
           VALUES ($1, $2, $3, $4, $5);`,
          [userId, orderId || null, data?.type || 'order_status', title, body]
        );
      } catch (err) {
        console.warn('Direct PG notification insert failed:', err);
      }
    } else if (supabase) {
      await supabase.from('notifications').insert({
        user_id: userId,
        order_id: orderId || null,
        type: data?.type || 'order_status',
        title,
        body,
      });
    }

    const fcmServerKey = process.env.FCM_SERVER_KEY || '';

    // 3. Dispatch to FCM if tokens and FCM_SERVER_KEY exist
    const pushResults = [];
    if (fcmServerKey && tokens.length > 0) {
      for (const tok of tokens) {
        try {
          const fcmRes = await fetch('https://fcm.googleapis.com/fcm/send', {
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
                sound,
                android_channel_id: 'eazyprint_orders_channel',
              },
              data: {
                order_id: orderId || '',
                type: data?.type || 'order_status',
                ...data,
              },
            }),
          });
          const fcmJson = await fcmRes.json();
          pushResults.push({ token: tok.fcm_token, result: fcmJson });
        } catch (pushErr) {
          console.warn('FCM send error for token:', tok.fcm_token, pushErr);
        }
      }
    }

    return NextResponse.json({
      success: true,
      registered_tokens_count: tokens.length,
      pushResults,
    });
  } catch (err: any) {
    console.error('Send Push Error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
