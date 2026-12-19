import { NextRequest } from 'next/server';
import { DocumentGetResponse, UploadResponse } from '@/lib/contracts';
import { corsHeaders, jsonError, jsonOk } from '@/lib/http';
import { getPrecomputedSampleById } from '@/lib/samples-loader';
import { getStore } from '@/lib/store';

export const dynamic = 'force-dynamic';

export async function OPTIONS(req: NextRequest) {
  return new Response(null, { status: 204, headers: corsHeaders(req) });
}

export async function POST(
  req: NextRequest,
  context: { params: { id: string } }
) {
  const sampleId = context.params?.id?.trim();
  const sample = sampleId ? getPrecomputedSampleById(sampleId) : undefined;

  if (!sample) {
    return jsonError(
      404,
      'SAMPLE_NOT_FOUND',
      `Sample '${sampleId || ''}' was not found.`,
      req
    );
  }

  const docId = `sample_${sample.id}`;
  const response: UploadResponse = {
    docId,
    filename: sample.filename,
    mimeType: sample.mimeType,
    pageCount: sample.pageCount,
    pages: sample.pages,
    text: sample.text,
    chunkCount: sample.chunks.length,
    warnings: [],
    truncated: false,
  };

  const meta: DocumentGetResponse = {
    ...response,
    createdAt: new Date().toISOString(),
  };

  await getStore().saveDocument(docId, { meta, chunks: sample.chunks });
  return jsonOk(response, 200, req);
}
