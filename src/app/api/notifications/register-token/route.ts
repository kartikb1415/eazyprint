import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { supabase } from '@/lib/supabase';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { userId, fcmToken, platform = 'android' } = body;

    if (!userId || !fcmToken) {
      return NextResponse.json(
        { error: 'userId and fcmToken are required fields.' },
        { status: 400 }
      );
    }

    // Try direct PostgreSQL pool first if available
    if (process.env.DATABASE_URL) {
      try {
        await query(
          `INSERT INTO public.device_tokens (user_id, fcm_token, platform, updated_at)
           VALUES ($1, $2, $3, NOW())
           ON CONFLICT (user_id, fcm_token) 
           DO UPDATE SET platform = EXCLUDED.platform, updated_at = NOW();`,
          [userId, fcmToken, platform]
        );

        return NextResponse.json({
          success: true,
          message: 'Device token registered successfully.',
        });
      } catch (dbErr) {
        console.warn('Direct PG query failed, falling back to Supabase client:', dbErr);
      }
    }

    // Supabase client fallback
    if (supabase) {
      const { error } = await supabase.from('device_tokens').upsert(
        {
          user_id: userId,
          fcm_token: fcmToken,
          platform,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id,fcm_token' }
      );

      if (error) {
        console.error('Supabase device_tokens upsert error:', error);
        return NextResponse.json({ error: error.message }, { status: 500 });
      }

      return NextResponse.json({
        success: true,
        message: 'Device token registered successfully via Supabase.',
      });
    }

    // In-memory / Mock fallback if DB is not configured in local test
    return NextResponse.json({
      success: true,
      message: 'Token received (simulated local environment).',
    });
  } catch (err: any) {
    console.error('Register Token Error:', err);
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}
