import { NextRequest, NextResponse } from 'next/server';
import { getEnvConfig } from './env';

const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 30;
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

/**
 * Computes CORS headers. Same-origin by default; allows configured origins if set.
 */
export function corsHeaders(req?: NextRequest): Record<string, string> {
  const origin = req?.headers.get('origin');
  if (!origin) return {};

  const { allowedOrigins } = getEnvConfig();
  if (allowedOrigins.includes(origin) || allowedOrigins.includes('*')) {
    return {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      Vary: 'Origin',
    };
  }
  return {};
}

export function jsonOk<T>(data: T, status = 200, req?: NextRequest) {
  return NextResponse.json(data, {
    status,
    headers: corsHeaders(req),
  });
}

export function jsonError(
  status: number,
  code: string,
  message: string,
  req?: NextRequest
) {
  return NextResponse.json(
    { error: { code, message } },
    {
      status,
      headers: corsHeaders(req),
    }
  );
}

/**
 * Basic in-memory sliding-window rate limiter per client IP.
 */
export function checkRateLimit(req: NextRequest): boolean {
  const forwarded = req.headers.get('x-forwarded-for');
  const ip = forwarded ? forwarded.split(',')[0].trim() : 'local';
  const now = Date.now();
  const entry = rateBuckets.get(ip);

  if (!entry || now > entry.resetAt) {
    rateBuckets.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return true;
  }

  if (entry.count >= RATE_MAX_REQUESTS) {
    return false;
  }

  entry.count += 1;
  return true;
}

/**
 * Sanitizes a user-supplied filename so no path traversal or control chars remain.
 */
export function sanitizeFilename(rawName: string): string {
  const base = rawName.split(/[\\/]/).pop() || 'document';
  const cleaned = base.replace(/[^a-zA-Z0-9._-]/g, '_').replace(/^\.+/, '');
  return (cleaned || 'document').slice(0, 120);
}
