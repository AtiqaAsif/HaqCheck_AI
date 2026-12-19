/**
 * Centralized environment configuration with safe defaults.
 * Never logs or exposes secret values.
 */
export function getEnvConfig() {
  const maxUploadMbRaw = Number(process.env.MAX_UPLOAD_MB ?? '4');
  const maxVisionPagesRaw = Number(process.env.MAX_VISION_PAGES ?? '10');

  return {
    geminiApiKey: process.env.GEMINI_API_KEY?.trim() || '',
    geminiModel: process.env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash',
    openaiApiKey: process.env.OPENAI_API_KEY?.trim() || '',
    openaiModel: process.env.OPENAI_MODEL?.trim() || 'gpt-4o-mini',
    kvRestApiUrl: process.env.KV_REST_API_URL?.trim() || '',
    kvRestApiToken: process.env.KV_REST_API_TOKEN?.trim() || '',
    redisUrl: process.env.REDIS_URL?.trim() || '',
    maxUploadMb: Number.isFinite(maxUploadMbRaw) && maxUploadMbRaw > 0 ? maxUploadMbRaw : 4,
    maxVisionPages:
      Number.isFinite(maxVisionPagesRaw) && maxVisionPagesRaw > 0
        ? Math.floor(maxVisionPagesRaw)
        : 10,
    mockApi: process.env.MOCK_API === 'true',
    embeddingsProvider: process.env.EMBEDDINGS_PROVIDER?.trim() || '',
    allowedOrigins: (process.env.ALLOWED_ORIGINS || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  };
}
