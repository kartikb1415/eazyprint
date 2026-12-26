import { NextResponse } from 'next/server';
import fs from 'fs/promises';
import path from 'path';
import os from 'os';
import { query } from '@/lib/db';
import { isCronAuthorized } from '@/lib/session';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';

const LOCAL_UPLOAD_ROOT = path.resolve(os.tmpdir(), 'eazyprint_uploads');

export async function GET(request: Request) {
  if (!isCronAuthorized(request)) {
    return NextResponse.json({ error: 'Unauthorized cron invocation.' }, { status: 401 });
  }

  try {
    // 1. Find file paths for expired orders before clearing them
    const expiredFilesRes = await query(
      `SELECT f.file_path
       FROM public.order_files f
       JOIN public.orders o ON o.id = f.order_id
       WHERE o.files_deleted_at IS NULL
         AND f.file_path <> ''
         AND (
           (o.status IN ('completed', 'cancelled', 'rejected') AND o.updated_at < NOW() - INTERVAL '24 hours')
           OR (o.status = 'pending_payment' AND o.created_at < NOW() - INTERVAL '24 hours')
         );`
    );

    const filePathsToDelete: string[] = expiredFilesRes.rows
      .map((r: any) => String(r.file_path || '').trim())
      .filter(Boolean);

    // Delete binary objects from Supabase Storage if configured
    if (filePathsToDelete.length > 0 && isSupabaseConfigured && supabase) {
      try {
        await supabase.storage.from('order-files').remove(filePathsToDelete);
      } catch (storageErr) {
        console.warn('Supabase storage cleanup error:', storageErr);
      }
    }

    // Also delete matching files from local temp upload directory if present
    for (const relPath of filePathsToDelete) {
      const target = path.resolve(LOCAL_UPLOAD_ROOT, relPath);
      if (target.startsWith(LOCAL_UPLOAD_ROOT + path.sep)) {
        await fs.unlink(target).catch(() => {});
      }
    }

    // 2. Cleanup expired order files in database
    let cleanedCount = 0;
    try {
      const spRes = await query(`SELECT public.cleanup_expired_order_files() as result;`);
      cleanedCount = spRes.rows[0]?.result?.orders_cleaned || 0;
    } catch {
      const expiredRes = await query(
        `WITH expired_orders AS (
           SELECT id FROM public.orders
           WHERE files_deleted_at IS NULL
             AND (
               (status IN ('completed', 'cancelled', 'rejected') AND updated_at < NOW() - INTERVAL '24 hours')
               OR (status = 'pending_payment' AND created_at < NOW() - INTERVAL '24 hours')
             )
         ),
         cleared_files AS (
           UPDATE public.order_files
           SET file_path = ''
           WHERE order_id IN (SELECT id FROM expired_orders)
           RETURNING id
         )
         UPDATE public.orders
         SET files_deleted_at = NOW()
         WHERE id IN (SELECT id FROM expired_orders)
         RETURNING id;`
      );
      cleanedCount = expiredRes.rowCount || 0;
    }

    // 3. Auto-close inactive shops (no heartbeat > 15 minutes)
    let closedShopsCount = 0;
    try {
      const shopSpRes = await query(`SELECT public.auto_close_inactive_shops() as result;`);
      closedShopsCount = shopSpRes.rows[0]?.result?.shops_closed || 0;
    } catch {
      const closeRes = await query(
        `UPDATE public.shops
         SET is_open = false, updated_at = NOW()
         WHERE is_open = true AND last_seen_at < NOW() - INTERVAL '15 minutes'
         RETURNING id;`
      );
      closedShopsCount = closeRes.rowCount || 0;
    }

    return NextResponse.json({
      success: true,
      timestamp: new Date().toISOString(),
      storage_files_deleted: filePathsToDelete.length,
      orders_files_cleaned: cleanedCount,
      inactive_shops_closed: closedShopsCount,
    });
  } catch (err: any) {
    console.error('Scheduled Cleanup Error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
