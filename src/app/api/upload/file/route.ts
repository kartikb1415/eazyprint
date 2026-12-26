import { NextResponse } from 'next/server';
import fs from 'fs/promises';
import path from 'path';
import os from 'os';
import { getSessionFromRequest } from '@/lib/session';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';

const LOCAL_UPLOAD_ROOT = path.resolve(os.tmpdir(), 'eazyprint_uploads');

const MIME_MAP: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};

export async function GET(request: Request) {
  try {
    const session = getSessionFromRequest(request);
    if (!session) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const relPath = searchParams.get('path');
    if (!relPath) {
      return NextResponse.json({ error: 'path parameter is required.' }, { status: 400 });
    }

    // Only allow the file owner or an authenticated shop_owner to preview/print files
    const ownerPrefix = session.userId.replace(/[^a-zA-Z0-9_-]/g, '_') + '/';
    if (!relPath.startsWith(ownerPrefix) && session.role !== 'shop_owner') {
      return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
    }

    // Check Supabase Storage first if configured
    if (isSupabaseConfigured && supabase) {
      const { data: signedData } = await supabase.storage
        .from('order-files')
        .createSignedUrl(relPath, 300);
      if (signedData?.signedUrl) {
        return NextResponse.redirect(signedData.signedUrl);
      }
    }

    // Serve safely from local temporary upload directory
    const resolved = path.resolve(LOCAL_UPLOAD_ROOT, relPath);
    if (!resolved.startsWith(LOCAL_UPLOAD_ROOT + path.sep)) {
      return NextResponse.json({ error: 'Invalid path.' }, { status: 400 });
    }

    const fileBuffer = await fs.readFile(resolved);
    const ext = path.extname(resolved).toLowerCase();
    const contentType = MIME_MAP[ext] || 'application/octet-stream';

    return new NextResponse(fileBuffer, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Content-Disposition': `inline; filename="${path.basename(resolved)}"`,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'private, max-age=300',
      },
    });
  } catch (err: any) {
    if (err?.code === 'ENOENT') {
      return NextResponse.json({ error: 'File not found or expired.' }, { status: 404 });
    }
    return NextResponse.json({ error: err.message || 'Failed to read file.' }, { status: 500 });
  }
}
