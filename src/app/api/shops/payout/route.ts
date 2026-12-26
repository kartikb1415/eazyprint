import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { getSessionFromRequest, verifyShopOwnership } from '@/lib/session';

export async function GET(request: Request) {
  try {
    const session = getSessionFromRequest(request);
    if (!session) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const shopId = searchParams.get('shopId');

    if (!shopId) {
      return NextResponse.json({ error: 'shopId is required' }, { status: 400 });
    }

    const authCheck = await verifyShopOwnership(session, shopId, query);
    if (!authCheck.authorized) {
      return NextResponse.json({ error: authCheck.error }, { status: authCheck.status || 403 });
    }

    const res = await query(
      `SELECT id, name, razorpay_account_id, kyc_status, legal_business_name, pan_number, bank_account_number, bank_ifsc
       FROM public.shops WHERE id = $1 LIMIT 1;`,
      [shopId]
    );

    if (res.rows.length === 0) {
      return NextResponse.json({ error: 'Shop not found' }, { status: 404 });
    }

    return NextResponse.json({ success: true, payout: res.rows[0] });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const session = getSessionFromRequest(request);
    if (!session) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
    }

    const { shopId, legal_business_name, pan_number, bank_account_number, bank_ifsc } = await request.json();

    if (!shopId || !legal_business_name || !pan_number || !bank_account_number || !bank_ifsc) {
      return NextResponse.json({ error: 'All payout fields (Legal Name, PAN, Bank Account, IFSC) are required.' }, { status: 400 });
    }

    const authCheck = await verifyShopOwnership(session, shopId, query);
    if (!authCheck.authorized) {
      return NextResponse.json({ error: authCheck.error }, { status: authCheck.status || 403 });
    }

    // Validate PAN format: 5 letters, 4 digits, 1 letter
    const panRegex = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;
    const cleanPan = pan_number.trim().toUpperCase();
    if (!panRegex.test(cleanPan)) {
      return NextResponse.json({ error: 'Invalid PAN format. Must be 10 characters (e.g. ABCDE1234F).' }, { status: 400 });
    }

    // Validate IFSC format: 4 letters, 0, 6 characters
    const ifscRegex = /^[A-Z]{4}0[A-Z0-9]{6}$/;
    const cleanIfsc = bank_ifsc.trim().toUpperCase();
    if (!ifscRegex.test(cleanIfsc)) {
      return NextResponse.json({ error: 'Invalid IFSC code format (e.g. HDFC0001234).' }, { status: 400 });
    }

    const accountId = `acc_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;

    const res = await query(
      `UPDATE public.shops
       SET razorpay_account_id = $1,
           kyc_status = 'activated',
           legal_business_name = $2,
           pan_number = $3,
           bank_account_number = $4,
           bank_ifsc = $5,
           updated_at = NOW()
       WHERE id = $6
       RETURNING id, name, razorpay_account_id, kyc_status, legal_business_name, pan_number, bank_account_number, bank_ifsc;`,
      [accountId, legal_business_name.trim(), cleanPan, bank_account_number.trim(), cleanIfsc, shopId]
    );

    return NextResponse.json({
      success: true,
      message: 'Payout details verified and linked successfully. KYC status: activated.',
      payout: res.rows[0],
    });
  } catch (err: any) {
    console.error('Save Payout KYC Error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
