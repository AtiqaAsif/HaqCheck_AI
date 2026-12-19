import { NextRequest } from 'next/server';
import pkg from '../../../package.json';
import { HealthResponse } from '@/lib/contracts';
import { getEnvConfig } from '@/lib/env';
import { corsHeaders, jsonOk } from '@/lib/http';

export const dynamic = 'force-dynamic';

export async function OPTIONS(req: NextRequest) {
  return new Response(null, { status: 204, headers: corsHeaders(req) });
}

export async function GET(req: NextRequest) {
  const cfg = getEnvConfig();
  const commit =
    process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ||
    process.env.GIT_COMMIT_SHA?.slice(0, 7) ||
    'local';

  const body: HealthResponse = {
    ok: true,
    version: pkg.version,
    commit,
    time: new Date().toISOString(),
    env: {
      llm: Boolean(cfg.geminiApiKey || cfg.openaiApiKey),
      storage: Boolean((cfg.kvRestApiUrl && cfg.kvRestApiToken) || cfg.redisUrl),
    },
  };

  return jsonOk(body, 200, req);
}
