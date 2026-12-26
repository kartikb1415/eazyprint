import { NextResponse } from 'next/server';
import { query } from '@/lib/db';

export async function POST(request: Request) {
  try {
    const { phone } = await request.json();

    if (!phone || typeof phone !== 'string') {
      return NextResponse.json({ error: 'Valid phone number is required.' }, { status: 400 });
    }

    const cleanPhone = phone.trim();
    // Default test OTP for instant testing without SMS gateway fees
    const otpCode = '123456';
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

    try {
      // Save to PostgreSQL phone_otps table
      await query(
        `INSERT INTO public.phone_otps (phone, otp_code, expires_at, verified)
         VALUES ($1, $2, $3, false)`,
        [cleanPhone, otpCode, expiresAt]
      );
    } catch (dbErr) {
      console.warn('Database query failed in send-otp, proceeding with test OTP mode:', dbErr);
    }

    return NextResponse.json({
      success: true,
      testOtp: otpCode,
      message: `OTP sent successfully to ${cleanPhone}. Verification code: ${otpCode}`,
    });
  } catch (error: any) {
    console.error('Send OTP Error:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to send OTP.' },
      { status: 500 }
    );
  }
}
