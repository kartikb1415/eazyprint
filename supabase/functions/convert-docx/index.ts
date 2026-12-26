import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { PDFDocument } from 'https://esm.sh/pdf-lib@1.17.9';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const formData = await req.formData();
    const file = formData.get('file') as File | null;

    if (!file) {
      return new Response(JSON.stringify({ error: 'No DOCX file provided.' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const cloudmersiveKey = Deno.env.get('CLOUDMERSIVE_API_KEY');
    const gotenbergUrl = Deno.env.get('GOTENBERG_URL');

    let pdfBytes: Uint8Array | null = null;

    // Option A: Gotenberg container conversion
    if (gotenbergUrl) {
      const gFormData = new FormData();
      gFormData.append('files', file, file.name);
      const res = await fetch(`${gotenbergUrl}/forms/libreoffice/convert`, {
        method: 'POST',
        body: gFormData,
      });
      if (res.ok) {
        const buf = await res.arrayBuffer();
        pdfBytes = new Uint8Array(buf);
      }
    }

    // Option B: Cloudmersive Convert API
    if (!pdfBytes && cloudmersiveKey) {
      const cFormData = new FormData();
      cFormData.append('inputFile', file, file.name);
      const res = await fetch('https://api.cloudmersive.com/convert/docx/to/pdf', {
        method: 'POST',
        headers: { 'Apikey': cloudmersiveKey },
        body: cFormData,
      });
      if (res.ok) {
        const buf = await res.arrayBuffer();
        pdfBytes = new Uint8Array(buf);
      }
    }

    // If conversion succeeded, calculate page count using pdf-lib
    if (pdfBytes) {
      const pdfDoc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
      const pageCount = pdfDoc.getPageCount();

      return new Response(
        JSON.stringify({
          success: true,
          page_count: pageCount,
          page_count_verified: true,
          converted: true,
        }),
        {
          status: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      );
    }

    // If conversion service is not configured or failed, return unverified fallback
    return new Response(
      JSON.stringify({
        success: false,
        page_count: 1,
        page_count_verified: false,
        message: 'DOCX conversion service unavailable. Please specify page count manually.',
      }),
      {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  } catch (err: any) {
    return new Response(
      JSON.stringify({
        success: false,
        page_count_verified: false,
        error: err.message || 'DOCX conversion failed.',
      }),
      {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  }
});
