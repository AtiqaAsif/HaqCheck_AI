import { NextRequest } from 'next/server';
import { ZodError } from 'zod';
import { AskCitation, AskRequestSchema, AskResponse } from '@/lib/contracts';
import { getEnvConfig } from '@/lib/env';
import { checkRateLimit, corsHeaders, jsonError, jsonOk } from '@/lib/http';
import { DocNotFoundError, retrieve } from '@/lib/retrieve';
import { getStore } from '@/lib/store';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const NOT_FOUND_URDU =
  'یہ معلومات آپ کی دستاویز یا ہمارے تصدیق شدہ ذرائع میں موجود نہیں ہے۔';

function buildQaPrompt(sourcesBlock: string, question: string): string {
  return `You are HaqCheck AI. Answer the user's question using ONLY the sources below.
The sources are chunks from (a) the user's uploaded document and (b) verified official procedure documents.

Rules:
1. Answer in simple, everyday Urdu (Urdu script), in 2–5 short sentences. If the user asked in English, you may answer in English with the same rules.
2. Use only facts present in the sources. Do not use general knowledge, even if you know the answer.
3. After the answer, add citations in this format: [Source: <source name>, page <page>] or [Source: <official source name>, <url>].
4. If the sources do not contain the answer, reply with: "${NOT_FOUND_URDU}" and suggest what document or office could provide it, only if a source says so.
5. Never invent amounts, dates, office names, phone numbers or procedures.
6. You explain documents and procedures; you are not a lawyer. Do not predict legal outcomes.

SOURCES:
${sourcesBlock}

USER QUESTION:
${question}`;
}

async function callLlmText(prompt: string): Promise<string> {
  const cfg = getEnvConfig();

  if (cfg.geminiApiKey) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cfg.geminiModel)}:generateContent?key=${encodeURIComponent(cfg.geminiApiKey)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.1 },
      }),
    });
    if (!res.ok) {
      throw new Error(`Gemini Q&A call failed with status ${res.status}`);
    }
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text =
      data.candidates?.[0]?.content?.parts
        ?.map((p) => p.text || '')
        .join('\n')
        .trim() || '';
    if (!text) throw new Error('Gemini returned empty response');
    return text;
  }

  if (cfg.openaiApiKey) {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.openaiApiKey}`,
      },
      body: JSON.stringify({
        model: cfg.openaiModel,
        temperature: 0.1,
        messages: [{ role: 'user', content: prompt }],
      }),
    });
    if (!res.ok) {
      throw new Error(`OpenAI Q&A call failed with status ${res.status}`);
    }
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = data.choices?.[0]?.message?.content?.trim() || '';
    if (!text) throw new Error('OpenAI returned empty response');
    return text;
  }

  throw new Error('No LLM API key is configured.');
}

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
    const { question, docId } = AskRequestSchema.parse(body);
    const cfg = getEnvConfig();
    if (!cfg.geminiApiKey && !cfg.openaiApiKey) {
      return jsonError(
        503,
        'LLM_NOT_CONFIGURED',
        'Chat requires GEMINI_API_KEY or OPENAI_API_KEY. Configure a language model provider and try again.',
        req
      );
    }

    const retrieved = await retrieve({
      query: question,
      docId,
      scope: docId ? 'both' : 'kb',
      topK: 5,
    });

    let results = [...retrieved.results];

    // If a document is active and BM25 returned no document chunks (e.g., broad question),
    // include the first document chunk so short 1-page bills/invoices can still be answered.
    if (docId && !results.some((r) => r.source === 'document')) {
      const stored = await getStore().getDocument(docId);
      if (stored && stored.chunks.length > 0) {
        const first = stored.chunks[0];
        results.unshift({
          chunkId: first.id,
          source: 'document',
          title: first.title,
          pageStart: first.pageStart,
          pageEnd: first.pageEnd,
          score: 0.1,
          text: first.text,
          citation: `${first.title}, p. ${first.pageStart}`,
        });
      }
    }

    if (results.length === 0) {
      const emptyResp: AskResponse = {
        answer: NOT_FOUND_URDU,
        citations: [],
        noRelevantResults: true,
      };
      return jsonOk(emptyResp, 200, req);
    }

    const sourcesBlock = results
      .map((r, i) => {
        const loc = r.sourceUrl ? `${r.title} (${r.sourceUrl})` : `${r.title}, page ${r.pageStart}`;
        return `[${i + 1}] Source: ${loc}\n${r.text}`;
      })
      .join('\n\n');

    const prompt = buildQaPrompt(sourcesBlock, question);
    const answer = await callLlmText(prompt);

    const citations: AskCitation[] = results.map((r) => ({
      title: r.title,
      pageStart: r.pageStart,
      pageEnd: r.pageEnd,
      citation: r.citation,
      source: r.source,
      ...(r.sourceUrl ? { sourceUrl: r.sourceUrl } : {}),
    }));

    const response: AskResponse = {
      answer,
      citations,
      noRelevantResults: false,
    };

    return jsonOk(response, 200, req);
  } catch (err) {
    if (err instanceof ZodError) {
      const msg = err.issues.map((i) => `${i.path.join('.') || 'body'}: ${i.message}`).join('; ');
      return jsonError(400, 'VALIDATION_ERROR', msg, req);
    }
    if (err instanceof DocNotFoundError) {
      return jsonError(404, 'DOC_NOT_FOUND', err.message, req);
    }
    console.error(`[ask] error=${err instanceof Error ? err.message : 'UnknownError'}`);
    return jsonError(500, 'QA_FAILED', 'Failed to answer the question.', req);
  }
}
