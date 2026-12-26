import { NextResponse } from 'next/server';
import { PDFDocument } from 'pdf-lib';
import fs from 'fs/promises';
import path from 'path';
import os from 'os';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import { getSessionFromRequest, signUploadToken } from '@/lib/session';

const LOCAL_UPLOAD_ROOT = path.join(os.tmpdir(), 'eazyprint_uploads');

export async function POST(request: Request) {
  try {
    const session = getSessionFromRequest(request);
    if (!session) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
    }

    const formData = await request.formData();
    const file = formData.get('file') as File | null;
    const orderDraftId = ((formData.get('orderDraftId') as string) || `draft_${Date.now()}`).replace(/[^a-zA-Z0-9_-]/g, '_');
    const customerId = session.userId.replace(/[^a-zA-Z0-9_-]/g, '_');

    if (!file) {
      return NextResponse.json({ error: 'No file provided.' }, { status: 400 });
    }

    if (file.size > 25 * 1024 * 1024) {
      return NextResponse.json({ error: 'File size exceeds 25 MB limit.' }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());

    // Magic bytes validation
    const isPdf = buffer[0] === 0x25 && buffer[1] === 0x50 && buffer[2] === 0x44 && buffer[3] === 0x46;
    const isPng = buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4E && buffer[3] === 0x47;
    const isJpeg = buffer[0] === 0xFF && buffer[1] === 0xD8 && buffer[2] === 0xFF;
    const isZipDocx = buffer[0] === 0x50 && buffer[1] === 0x4B && buffer[2] === 0x03 && buffer[3] === 0x04;

    const ext = file.name.split('.').pop()?.toLowerCase();
    const isValid = isPdf || isPng || isJpeg || (isZipDocx && ext === 'docx');

    if (!isValid) {
      return NextResponse.json(
        { error: 'File failed signature validation. Please upload a valid PDF, DOCX, JPG, or PNG.' },
        { status: 400 }
      );
    }

    // Server-side PDF page verification using pdf-lib
    let verifiedPageCount = 1;
    let pageCountVerified = ext !== 'docx';
    let isPasswordProtected = false;

    if (isPdf) {
      try {
        const pdfDoc = await PDFDocument.load(buffer, {
          ignoreEncryption: false,
          updateMetadata: false,
        });
        verifiedPageCount = Math.max(pdfDoc.getPageCount(), 1);
        pageCountVerified = true;
      } catch (pdfErr: any) {
        const msg = String(pdfErr?.message || '').toLowerCase();
        if (msg.includes('encrypt') || msg.includes('password')) {
          isPasswordProtected = true;
          pageCountVerified = false;
        } else {
          return NextResponse.json(
            { error: 'Corrupted or unreadable PDF structure.' },
            { status: 400 }
          );
        }
      }
    }

    const sanitizedName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const storagePath = `${customerId}/${orderDraftId}/${Date.now()}_${sanitizedName}`;
    const uploadToken = signUploadToken({
      filePath: storagePath,
      pageCount: verifiedPageCount,
      verified: pageCountVerified,
    });

    // 1. Upload to Supabase Storage private bucket if configured
    if (isSupabaseConfigured && supabase) {
      try {
        const { error: uploadError } = await supabase.storage
          .from('order-files')
          .upload(storagePath, buffer, {
            contentType: file.type || 'application/octet-stream',
            upsert: true,
          });

        if (!uploadError) {
          const { data: signedData } = await supabase.storage
            .from('order-files')
            .createSignedUrl(storagePath, 900);

          return NextResponse.json({
            success: true,
            filePath: storagePath,
            previewUrl: signedData?.signedUrl,
            verifiedPageCount,
            pageCountVerified,
            isPasswordProtected,
            uploadToken,
            sizeBytes: file.size,
            originalName: file.name,
            mimeType: file.type,
          });
        }
      } catch (e) {
        console.warn('Supabase storage upload error:', e);
      }
    }

    // 2. Local temporary storage fallback for zero-cost demo preview & shop download
    const targetPath = path.resolve(LOCAL_UPLOAD_ROOT, storagePath);
    if (!targetPath.startsWith(path.resolve(LOCAL_UPLOAD_ROOT))) {
      return NextResponse.json({ error: 'Invalid storage path.' }, { status: 400 });
    }
    await fs.mkdir(path.dirname(targetPath), { recursive: true });
    await fs.writeFile(targetPath, buffer);

    return NextResponse.json({
      success: true,
      filePath: storagePath,
      previewUrl: `/api/upload/file?path=${encodeURIComponent(storagePath)}`,
      verifiedPageCount,
      pageCountVerified,
      isPasswordProtected,
      uploadToken,
      sizeBytes: file.size,
      originalName: file.name,
      mimeType: file.type,
    });
  } catch (error: any) {
    console.error('File Upload Error:', error);
    return NextResponse.json({ error: error.message || 'File upload failed.' }, { status: 500 });
  }
}
