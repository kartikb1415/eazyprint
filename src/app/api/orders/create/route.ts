import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { getSessionFromRequest, verifyUploadToken } from '@/lib/session';
import { calculatePagesFromRange } from '@/lib/fileProcessing';

export async function POST(request: Request) {
  try {
    const session = getSessionFromRequest(request);
    if (!session) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
    }

    const body = await request.json();
    const { customerId: requestedCustomerId, shopId, files, extras, note } = body;
    const customerId = session.userId;

    if (requestedCustomerId && requestedCustomerId !== session.userId) {
      return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
    }

    if (!customerId || !shopId) {
      return NextResponse.json({ error: 'Customer ID and Shop ID are required.' }, { status: 400 });
    }

    if (!Array.isArray(files) || files.length === 0) {
      return NextResponse.json({ error: 'At least one file is required to place an order.' }, { status: 400 });
    }

    if (files.length > 10) {
      return NextResponse.json({ error: 'Maximum 10 files allowed per order.' }, { status: 400 });
    }

    // Rate-limit check: Max 10 pending orders per user
    const pendingCountRes = await query(
      `SELECT COUNT(*)::INT as count FROM public.orders WHERE customer_id = $1 AND status = 'pending_payment'`,
      [customerId]
    );

    if (pendingCountRes.rows[0].count >= 10) {
      return NextResponse.json(
        { error: 'You have reached the limit of 10 pending orders. Please cancel older pending orders before placing new ones.' },
        { status: 429 }
      );
    }

    // Reconcile file page counts against server-signed upload tokens when provided
    const verifiedFiles = files.map((f: any) => {
      if (f.upload_token) {
        const tokenData = verifyUploadToken(f.upload_token);
        if (!tokenData) {
          throw new Error(`Invalid or expired upload verification token for ${f.original_name || 'file'}.`);
        }
        const trustedPageCount = calculatePagesFromRange(f.page_range || 'all', tokenData.pageCount);
        return {
          ...f,
          file_path: tokenData.filePath,
          page_count: trustedPageCount,
          page_count_verified: tokenData.verified,
        };
      }
      return {
        ...f,
        page_count: Math.max(1, parseInt(String(f.page_count || 1), 10) || 1),
      };
    });

    // Server-side price calculation (NEVER trust client price!)
    const calcRes = await query(
      `SELECT public.calculate_order_price($1, $2::jsonb, $3::jsonb) AS result;`,
      [shopId, JSON.stringify(verifiedFiles), JSON.stringify(extras || [])]
    );

    const calc = calcRes.rows[0]?.result;
    if (!calc) {
      return NextResponse.json({ error: 'Could not calculate order price.' }, { status: 500 });
    }

    const { subtotal, platform_fee, total, price_snapshot, files_breakdown, extras_breakdown } = calc;

    // Create Order row
    const orderId = `ord_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const cleanNote = note ? String(note).substring(0, 200) : null;

    const orderInsertRes = await query(
      `INSERT INTO public.orders (
        id, customer_id, shop_id, status, subtotal, platform_fee, total, note, price_snapshot, created_at, updated_at
      ) VALUES ($1, $2, $3, 'pending_payment', $4, $5, $6, $7, $8::jsonb, NOW(), NOW())
      RETURNING *;`,
      [orderId, customerId, shopId, subtotal, platform_fee, total, cleanNote, JSON.stringify(price_snapshot)]
    );

    const createdOrder = orderInsertRes.rows[0];

    // Insert Order Files
    for (let i = 0; i < verifiedFiles.length; i++) {
      const f = verifiedFiles[i];
      const fb = files_breakdown[i] || {};
      const fileId = `file_${Date.now()}_${i}`;

      await query(
        `INSERT INTO public.order_files (
          id, order_id, file_path, original_name, mime_type, size_bytes,
          page_count, page_count_verified, color_mode, paper_size, sides,
          copies, page_range, line_total, created_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, NOW());`,
        [
          fileId,
          orderId,
          f.file_path || `uploads/${orderId}/${f.original_name || 'document.pdf'}`,
          f.original_name || 'Document',
          f.mime_type || 'application/pdf',
          f.size_bytes || 1024,
          f.page_count || 1,
          f.page_count_verified ?? true,
          f.color_mode || 'bw',
          f.paper_size || 'a4',
          f.sides || 'single',
          f.copies || 1,
          f.page_range || 'all',
          fb.line_total || 0.00,
        ]
      );
    }

    // Insert Order Extras
    if (Array.isArray(extras)) {
      for (let i = 0; i < extras.length; i++) {
        const ext = extras[i];
        const eb = extras_breakdown.find((x: any) => x.item_key === ext.item_key);
        if (eb) {
          const extraId = `ext_${Date.now()}_${i}`;
          await query(
            `INSERT INTO public.order_extras (
              id, order_id, item_key, quantity, line_total, created_at
            ) VALUES ($1, $2, $3, $4, $5, NOW());`,
            [extraId, orderId, ext.item_key, ext.quantity || 1, eb.line_total]
          );
        }
      }
    }

    return NextResponse.json({
      success: true,
      orderId,
      order: createdOrder,
      calculation: calc,
    });
  } catch (error: any) {
    console.error('Create Order Error:', error);
    const msg = error.message || 'Failed to place order.';

    if (msg.includes('SHOP_CLOSED')) {
      return NextResponse.json({ error: 'This shop just closed. Orders cannot be accepted.' }, { status: 400 });
    }

    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
