import { getEnvConfig } from './env';

const VISION_PROMPT =
  'Transcribe ALL visible text faithfully, preserve reading order and tables as plain text/markdown, handle mixed Urdu and English, and never summarize or invent. If there is no text, return a one-line description marked [no text found].';

const REQUEST_TIMEOUT_MS = 20_000;
const MAX_RETRIES = 2;

async function fetchWithRetry(
  url: string,
  init: RequestInit
): Promise<Response> {
  let lastErr: unknown;

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
      const res = await fetch(url, { ...init, signal: controller.signal });
      clearTimeout(timer);

      if (res.ok) return res;
      if (res.status >= 400 && res.status < 500 && res.status !== 429) {
        const errText = await res.text().catch(() => '');
        throw new Error(`Vision API returned ${res.status}: ${errText.slice(0, 200)}`);
      }
      lastErr = new Error(`Vision API transient error ${res.status}`);
    } catch (err) {
      clearTimeout(timer);
      lastErr = err;
    }

    if (attempt < MAX_RETRIES) {
      const backoffMs = 500 * Math.pow(2, attempt);
      await new Promise((r) => setTimeout(r, backoffMs));
    }
  }

  throw lastErr instanceof Error ? lastErr : new Error('Vision API call failed');
}

async function callGeminiVision(
  base64Data: string,
  mimeType: string,
  apiKey: string,
  model: string
): Promise<string> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetchWithRetry(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [
        {
          parts: [
            { text: VISION_PROMPT },
            { inline_data: { mime_type: mimeType, data: base64Data } },
          ],
        },
      ],
      generationConfig: { temperature: 0 },
    }),
  });

  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const text =
    data.candidates?.[0]?.content?.parts
      ?.map((p) => p.text || '')
      .join('\n')
      .trim() || '';

  return text || '[no text found]';
}

async function callOpenAiVision(
  base64Data: string,
  mimeType: string,
  apiKey: string,
  model: string
): Promise<string> {
  const contentPart =
    mimeType === 'application/pdf'
      ? {
          type: 'file',
          file: {
            filename: 'page.pdf',
            file_data: `data:application/pdf;base64,${base64Data}`,
          },
        }
      : {
          type: 'image_url',
          image_url: { url: `data:${mimeType};base64,${base64Data}` },
        };

  const res = await fetchWithRetry('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0,
      messages: [
        {
          role: 'user',
          content: [{ type: 'text', text: VISION_PROMPT }, contentPart],
        },
      ],
    }),
  });

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const text = data.choices?.[0]?.message?.content?.trim() || '';
  return text || '[no text found]';
}

/**
 * Transcribes an image or single-page PDF buffer using the configured vision provider.
 */
export async function transcribeWithVision(
  buffer: Buffer,
  mimeType: string
): Promise<string> {
  const cfg = getEnvConfig();
  const base64Data = buffer.toString('base64');

  if (cfg.geminiApiKey) {
    return callGeminiVision(base64Data, mimeType, cfg.geminiApiKey, cfg.geminiModel);
  }
  if (cfg.openaiApiKey) {
    return callOpenAiVision(base64Data, mimeType, cfg.openaiApiKey, cfg.openaiModel);
  }

  throw new Error('No vision provider API key is configured (GEMINI_API_KEY or OPENAI_API_KEY).');
}
