import { PDFDocument } from 'pdf-lib';

export const MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB
export const MAX_FILES_PER_ORDER = 10;
export const ALLOWED_MIME_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
];

export interface FileValidationResult {
  valid: boolean;
  error?: string;
  detectedType?: 'pdf' | 'image' | 'docx' | 'unknown';
}

/**
 * Validates a file by inspecting magic bytes in its first few bytes.
 */
export async function validateFileMagicBytes(file: File): Promise<FileValidationResult> {
  if (file.size > MAX_FILE_SIZE_BYTES) {
    return {
      valid: false,
      error: `File size exceeds 25 MB limit (${(file.size / (1024 * 1024)).toFixed(1)} MB).`,
    };
  }

  try {
    const slice = file.slice(0, 8);
    const buffer = await slice.arrayBuffer();
    const bytes = new Uint8Array(buffer);

    // PDF: %PDF- (0x25, 0x50, 0x44, 0x46)
    if (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) {
      return { valid: true, detectedType: 'pdf' };
    }

    // PNG: \x89PNG (0x89, 0x50, 0x4E, 0x47)
    if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4E && bytes[3] === 0x47) {
      return { valid: true, detectedType: 'image' };
    }

    // JPEG: 0xFF, 0xD8, 0xFF
    if (bytes[0] === 0xFF && bytes[1] === 0xD8 && bytes[2] === 0xFF) {
      return { valid: true, detectedType: 'image' };
    }

    // DOCX (ZIP archive: PK\x03\x04): 0x50, 0x4B, 0x03, 0x04
    if (bytes[0] === 0x50 && bytes[1] === 0x4B && bytes[2] === 0x03 && bytes[3] === 0x04) {
      // Check file name ends with .docx
      if (file.name.toLowerCase().endsWith('.docx')) {
        return { valid: true, detectedType: 'docx' };
      }
    }

    // Fallback: check extension if standard magic bytes variation
    const ext = file.name.split('.').pop()?.toLowerCase();
    if (ext === 'pdf') return { valid: true, detectedType: 'pdf' };
    if (ext === 'jpg' || ext === 'jpeg' || ext === 'png') return { valid: true, detectedType: 'image' };
    if (ext === 'docx') return { valid: true, detectedType: 'docx' };

    return {
      valid: false,
      error: 'Unsupported file type. Please upload PDF, DOCX, JPG, or PNG files.',
      detectedType: 'unknown',
    };
  } catch (err: any) {
    return {
      valid: false,
      error: `Could not inspect file: ${err.message}`,
      detectedType: 'unknown',
    };
  }
}

export interface PageCountResult {
  pages: number;
  verified: boolean;
  error?: string;
  isPasswordProtected?: boolean;
}

/**
 * Counts pages in a PDF file on-device using pdf-lib.
 */
export async function getPdfPageCount(file: File): Promise<PageCountResult> {
  try {
    const arrayBuffer = await file.arrayBuffer();
    const pdfDoc = await PDFDocument.load(arrayBuffer, {
      ignoreEncryption: false,
      updateMetadata: false,
    });
    const pages = pdfDoc.getPageCount();
    return {
      pages: Math.max(pages, 1),
      verified: true,
    };
  } catch (err: any) {
    const errMsg = err?.message || '';
    if (
      errMsg.toLowerCase().includes('encrypt') ||
      errMsg.toLowerCase().includes('password') ||
      errMsg.toLowerCase().includes('protected')
    ) {
      return {
        pages: 1,
        verified: false,
        isPasswordProtected: true,
        error: 'This PDF is password-protected. Please upload an unprotected file or enter page count manually.',
      };
    }
    return {
      pages: 1,
      verified: false,
      error: 'Corrupted or unreadable PDF structure. Please check the file.',
    };
  }
}

/**
 * Parses user custom page range string like "1-5, 8, 11-14" and returns total page count.
 */
export function calculatePagesFromRange(rangeStr: string, totalDocPages: number): number {
  if (!rangeStr || rangeStr.trim().toLowerCase() === 'all') {
    return totalDocPages;
  }

  const parts = rangeStr.split(',');
  const selectedPages = new Set<number>();

  for (const part of parts) {
    const trimmed = part.trim();
    if (!trimmed) continue;

    if (trimmed.includes('-')) {
      const [startStr, endStr] = trimmed.split('-');
      const start = parseInt(startStr, 10);
      const end = parseInt(endStr, 10);

      if (!isNaN(start) && !isNaN(end) && start <= end) {
        for (let p = Math.max(1, start); p <= Math.min(totalDocPages, end); p++) {
          selectedPages.add(p);
        }
      }
    } else {
      const single = parseInt(trimmed, 10);
      if (!isNaN(single) && single >= 1 && single <= totalDocPages) {
        selectedPages.add(single);
      }
    }
  }

  return selectedPages.size > 0 ? selectedPages.size : totalDocPages;
}
