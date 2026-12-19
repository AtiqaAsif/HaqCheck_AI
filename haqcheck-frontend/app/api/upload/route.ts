import crypto from 'node:crypto';
import { NextRequest } from 'next/server';
import { chunkDocument } from '@/lib/chunking';
import {
  ALLOWED_MIME_TYPES,
  AllowedMimeType,
  DocumentGetResponse,
  UploadResponse,
} from '@/lib/contracts';
import { getEnvConfig } from '@/lib/env';
import { DocumentParseError, extractDocument } from '@/lib/extract';
import {
  checkRateLimit,
  corsHeaders,
  jsonError,
  jsonOk,
  sanitizeFilename,
} from '@/lib/http';
import { getStore } from '@/lib/store';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function OPTIONS(req: NextRequest) {
  return new Response(null, { status: 204, headers: corsHeaders(req) });
}

export async function POST(req: NextRequest) {
  const startMs = Date.now();
  if (!checkRateLimit(req)) {
    return jsonError(429, 'RATE_LIMITED', 'Too many requests. Please wait a minute.', req);
  }

  const cfg = getEnvConfig();
  const maxBytes = cfg.maxUploadMb * 1024 * 1024;

  // Quick Content-Length pre-check before reading body
  const contentLengthHeader = req.headers.get('content-length');
  if (contentLengthHeader) {
    const declaredSize = Number(contentLengthHeader);
    if (Number.isFinite(declaredSize) && declaredSize > maxBytes + 65_536) {
      return jsonError(
        413,
        'PAYLOAD_TOO_LARGE',
        `File exceeds the ${cfg.maxUploadMb} MB upload limit.`,
        req
      );
    }
  }

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return jsonError(400, 'INVALID_FORM_DATA', 'Expected multipart/form-data with field "file".', req);
  }

  const fileEntry = formData.get('file');
  if (!fileEntry || typeof fileEntry === 'string') {
    return jsonError(400, 'MISSING_FILE', 'Missing required form field "file".', req);
  }

  const filename = sanitizeFilename(fileEntry.name || 'document');
  const mimeType = (fileEntry.type || '').split(';')[0].trim().toLowerCase();

  if (!ALLOWED_MIME_TYPES.includes(mimeType as AllowedMimeType)) {
    return jsonError(
      415,
      'UNSUPPORTED_MEDIA_TYPE',
      `Unsupported file type "${mimeType || 'unknown'}". Allowed: PDF, PNG, JPEG, WEBP, TXT, Markdown.`,
      req
    );
  }

  const arrayBuffer = await fileEntry.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  if (buffer.byteLength === 0) {
    return jsonError(400, 'EMPTY_FILE', 'Uploaded file is empty.', req);
  }

  if (buffer.byteLength > maxBytes) {
    return jsonError(
      413,
      'PAYLOAD_TOO_LARGE',
      `File exceeds the ${cfg.maxUploadMb} MB upload limit (${(buffer.byteLength / (1024 * 1024)).toFixed(2)} MB received).`,
      req
    );
  }

  const docId = `doc_${crypto.randomBytes(8).toString('hex')}`;

  try {
    const extracted = await extractDocument(buffer, mimeType as AllowedMimeType);
    const chunks = chunkDocument({
      docId,
      source: 'document',
      title: filename,
      pages: extracted.pages,
    });
    if (chunks.length === 0) {
      throw new DocumentParseError(
        'NO_TEXT_EXTRACTED',
        'No readable text could be extracted from this document. Try a clearer scan or image.'
      );
    }

    const response: UploadResponse = {
      docId,
      filename,
      mimeType,
      pageCount: extracted.pageCount,
      pages: extracted.pages,
      text: extracted.text,
      chunkCount: chunks.length,
      warnings: extracted.warnings,
      truncated: extracted.truncated,
    };

    const meta: DocumentGetResponse = {
      ...response,
      createdAt: new Date().toISOString(),
    };

    await getStore().saveDocument(docId, { meta, chunks });

    console.info(
      `[upload] docId=${docId} mime=${mimeType} bytes=${buffer.byteLength} pages=${extracted.pageCount} chunks=${chunks.length} ms=${Date.now() - startMs}`
    );

    return jsonOk(response, 200, req);
  } catch (err) {
    if (err instanceof DocumentParseError) {
      const status = err.code === 'VISION_NOT_CONFIGURED' ? 503 : 422;
      return jsonError(status, err.code, err.message, req);
    }
    console.error(
      `[upload] docId=${docId} failed ms=${Date.now() - startMs} err=${err instanceof Error ? err.name : 'UnknownError'}`
    );
    return jsonError(
      500,
      'EXTRACTION_FAILED',
      'Failed to process the uploaded document.',
      req
    );
  }
}
