import { NextRequest } from 'next/server';
import { ZodError } from 'zod';
import { RetrieveRequestSchema } from '@/lib/contracts';
import { checkRateLimit, corsHeaders, jsonError, jsonOk } from '@/lib/http';
import { DocNotFoundError, retrieve } from '@/lib/retrieve';

export const dynamic = 'force-dynamic';

export async function OPTIONS(req: NextRequest) {
  return new Response(null, { status: 204, headers: corsHeaders(req) });
}

export async function POST(req: NextRequest) {
  if (!checkRateLimit(req)) {
    return jsonError(429, 'RATE_LIMITED', 'Too many requests. Please wait a minute.', req);
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError(400, 'INVALID_JSON', 'Request body must be valid JSON.', req);
  }

  try {
    const parsed = RetrieveRequestSchema.parse(body);
    const result = await retrieve(parsed);
    return jsonOk(result, 200, req);
  } catch (err) {
    if (err instanceof ZodError) {
      const msg = err.issues.map((i) => `${i.path.join('.') || 'body'}: ${i.message}`).join('; ');
      return jsonError(400, 'VALIDATION_ERROR', msg, req);
    }
    if (err instanceof DocNotFoundError) {
      return jsonError(404, 'DOC_NOT_FOUND', err.message, req);
    }
    console.error(`[retrieve] error=${err instanceof Error ? err.name : 'UnknownError'}`);
    return jsonError(500, 'RETRIEVE_FAILED', 'Failed to execute retrieval query.', req);
  }
}
