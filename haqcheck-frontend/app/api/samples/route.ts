import { NextRequest } from 'next/server';
import { SamplesListResponse } from '@/lib/contracts';
import { corsHeaders, jsonOk } from '@/lib/http';
import { getPrecomputedSamples } from '@/lib/samples-loader';

export const dynamic = 'force-dynamic';

export async function OPTIONS(req: NextRequest) {
  return new Response(null, { status: 204, headers: corsHeaders(req) });
}

export async function GET(req: NextRequest) {
  const samples = getPrecomputedSamples().map((s) => ({
    id: s.id,
    title: s.title,
    filename: s.filename,
    mimeType: s.mimeType,
    pageCount: s.pageCount,
    description: s.description,
  }));

  const body: SamplesListResponse = { samples };
  return jsonOk(body, 200, req);
}
