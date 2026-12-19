import { PDFDocument } from 'pdf-lib';
import { extractText } from 'unpdf';
import { AllowedMimeType, PageInfo } from './contracts';
import { getEnvConfig } from './env';
import {
  cleanPageText,
  formatCanonicalText,
  removeRepeatedHeadersFooters,
} from './text-cleaning';
import { transcribeWithVision } from './vision';

export class DocumentParseError extends Error {
  constructor(
    public readonly code: string,
    message: string
  ) {
    super(message);
    this.name = 'DocumentParseError';
  }
}

export interface ExtractionResult {
  pageCount: number;
  pages: PageInfo[];
  text: string;
  warnings: string[];
  truncated: boolean;
}

const VISION_MIN_CHARS = 40;
const VISION_CONCURRENCY = 3;

async function runWithConcurrency<T>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<void>
): Promise<void> {
  let nextIndex = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (nextIndex < items.length) {
      const current = nextIndex++;
      await worker(items[current]);
    }
  });
  await Promise.all(runners);
}

async function extractPdf(buffer: Buffer): Promise<ExtractionResult> {
  const { maxVisionPages } = getEnvConfig();
  const warnings: string[] = [];

  let rawPages: string[] = [];
  try {
    const result = await extractText(new Uint8Array(buffer), { mergePages: false });
    rawPages = Array.isArray(result.text) ? result.text : [String(result.text ?? '')];
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const isEncrypted = /password|encrypt/i.test(msg);
    throw new DocumentParseError(
      isEncrypted ? 'PDF_ENCRYPTED' : 'PDF_CORRUPT',
      isEncrypted
        ? 'This PDF is password-protected or encrypted. Please upload an unlocked PDF.'
        : 'Unable to parse PDF. The file may be corrupted or invalid.'
    );
  }

  if (rawPages.length === 0) {
    throw new DocumentParseError('PDF_EMPTY', 'The PDF contains no pages.');
  }

  const cleanedInitial = removeRepeatedHeadersFooters(
    rawPages.map((p) => cleanPageText(p))
  );

  const pages: PageInfo[] = cleanedInitial.map((text, idx) => ({
    page: idx + 1,
    text,
    source: 'text',
    charCount: text.length,
  }));

  const needsVisionIndices = pages
    .map((p, idx) => (p.charCount < VISION_MIN_CHARS ? idx : -1))
    .filter((idx) => idx !== -1);

  let truncated = false;
  let targetIndices = needsVisionIndices;

  if (needsVisionIndices.length > maxVisionPages) {
    truncated = true;
    targetIndices = needsVisionIndices.slice(0, maxVisionPages);
    warnings.push(
      `Vision OCR capped at ${maxVisionPages} pages (${needsVisionIndices.length} scanned pages detected).`
    );
  }

  if (targetIndices.length > 0) {
    let srcPdf: PDFDocument | null = null;
    try {
      srcPdf = await PDFDocument.load(buffer, { ignoreEncryption: false });
    } catch {
      warnings.push('Could not split scanned PDF pages for vision fallback.');
    }

    if (srcPdf) {
      await runWithConcurrency(targetIndices, VISION_CONCURRENCY, async (idx) => {
        const pageNum = idx + 1;
        try {
          const singleDoc = await PDFDocument.create();
          const [copied] = await singleDoc.copyPages(srcPdf!, [idx]);
          singleDoc.addPage(copied);
          const singleBytes = await singleDoc.save();

          const visionRaw = await transcribeWithVision(
            Buffer.from(singleBytes),
            'application/pdf'
          );
          const cleaned = cleanPageText(visionRaw);
          pages[idx] = {
            page: pageNum,
            text: cleaned,
            source: 'vision',
            charCount: cleaned.length,
          };
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Vision fallback failed';
          warnings.push(`Page ${pageNum} vision fallback failed: ${msg}`);
        }
      });
    }
  }

  const finalTexts = removeRepeatedHeadersFooters(pages.map((p) => p.text));
  const finalPages: PageInfo[] = pages.map((p, idx) => ({
    ...p,
    text: finalTexts[idx],
    charCount: finalTexts[idx].length,
  }));

  return {
    pageCount: finalPages.length,
    pages: finalPages,
    text: formatCanonicalText(finalPages),
    warnings,
    truncated,
  };
}

async function extractImage(
  buffer: Buffer,
  mimeType: string
): Promise<ExtractionResult> {
  const { geminiApiKey, openaiApiKey } = getEnvConfig();
  if (!geminiApiKey && !openaiApiKey) {
    throw new DocumentParseError(
      'VISION_NOT_CONFIGURED',
      'Image OCR requires GEMINI_API_KEY or OPENAI_API_KEY. Configure a vision provider and try again.'
    );
  }

  let rawText: string;

  try {
    rawText = await transcribeWithVision(buffer, mimeType);
  } catch (err) {
    console.error(
      `[extract] image vision transcription failed: ${err instanceof Error ? err.message : 'UnknownError'}`
    );
    throw new DocumentParseError(
      'IMAGE_OCR_FAILED',
      'Could not extract text from this image. Try a clearer, upright image or check the configured vision provider.'
    );
  }

  const text = cleanPageText(rawText);
  if (!text || /^\[no text found\]$/i.test(text)) {
    throw new DocumentParseError(
      'IMAGE_TEXT_NOT_FOUND',
      'No readable text was found in this image. Try a clearer, upright image.'
    );
  }

  const pages: PageInfo[] = [
    {
      page: 1,
      text,
      source: 'vision',
      charCount: text.length,
    },
  ];

  return {
    pageCount: 1,
    pages,
    text: formatCanonicalText(pages),
    warnings: [],
    truncated: false,
  };
}

function extractPlainText(buffer: Buffer): ExtractionResult {
  const raw = buffer.toString('utf8');
  const rawPages = raw.includes('\f') ? raw.split('\f') : [raw];
  const cleanedPages = removeRepeatedHeadersFooters(
    rawPages.map((p) => cleanPageText(p))
  );

  const pages: PageInfo[] = cleanedPages.map((text, idx) => ({
    page: idx + 1,
    text,
    source: 'text',
    charCount: text.length,
  }));

  return {
    pageCount: pages.length,
    pages,
    text: formatCanonicalText(pages),
    warnings: [],
    truncated: false,
  };
}

export async function extractDocument(
  buffer: Buffer,
  mimeType: AllowedMimeType
): Promise<ExtractionResult> {
  if (mimeType === 'application/pdf') {
    return extractPdf(buffer);
  }
  if (
    mimeType === 'image/png' ||
    mimeType === 'image/jpeg' ||
    mimeType === 'image/webp'
  ) {
    return extractImage(buffer, mimeType);
  }
  return extractPlainText(buffer);
}
