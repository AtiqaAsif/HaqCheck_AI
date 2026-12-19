import { NextRequest } from 'next/server';
import { corsHeaders, jsonError, jsonOk } from '@/lib/http';
import { getStore } from '@/lib/store';

export const dynamic = 'force-dynamic';

export async function OPTIONS(req: NextRequest) {
  return new Response(null, { status: 204, headers: corsHeaders(req) });
}

export async function GET(
  req: NextRequest,
  context: { params: { docId: string } }
) {
  const docId = context.params?.docId?.trim();
  if (!docId) {
    return jsonError(400, 'INVALID_DOC_ID', 'Document ID is required.', req);
  }

  try {
    const stored = await getStore().getDocument(docId);
    if (!stored) {
      return jsonError(
        404,
        'DOC_NOT_FOUND',
        `Document '${docId}' was not found or has expired.`,
        req
      );
    }
    return jsonOk(stored.meta, 200, req);
  } catch {
    return jsonError(500, 'STORE_ERROR', 'Failed to retrieve document.', req);
  }
}
