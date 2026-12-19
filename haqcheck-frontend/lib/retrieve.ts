import {
  Chunk,
  RetrieveRequest,
  RetrieveRequestSchema,
  RetrieveResponse,
  RetrieveResultItem,
} from './contracts';
import { getEnvConfig } from './env';
import { getKbChunks } from './kb-loader';
import { getStore } from './store';
import { normalizeForSearch } from './text-cleaning';

export class DocNotFoundError extends Error {
  constructor(docId: string) {
    super(`Document '${docId}' was not found or has expired.`);
    this.name = 'DocNotFoundError';
  }
}

const MIN_SCORE = 0.25;

const STOPWORDS = new Set([
  'the', 'a', 'an', 'is', 'are', 'was', 'were', 'be', 'been', 'what', 'how',
  'when', 'where', 'who', 'which', 'i', 'me', 'my', 'to', 'of', 'in', 'on',
  'for', 'and', 'or', 'if', 'at', 'by', 'from', 'with', 'as', 'this', 'that',
  'kya', 'hai', 'hain', 'mera', 'meri', 'mujhe', 'karun', 'karna', 'agar',
  'main', 'toh', 'ka', 'ki', 'ke', 'se', 'par', 'bhi',
  // Common Urdu stopwords (normalized)
  'کا', 'کی', 'کے', 'کو', 'میں', 'سے', 'پر', 'اور', 'یہ', 'وہ', 'ہوں', 'ہیں', 'ہے', 'تھا', 'تھی',
]);

const SYNONYMS: Record<string, string[]> = {
  kitna: ['total', 'payable', 'amount'],
  kitnay: ['total', 'units'],
  late: ['late', 'surcharge', 'due'],
  pay: ['payment', 'payable'],
  shikayat: ['complaint'],
  ghalat: ['incorrect', 'wrong', 'complaint'],
  bijli: ['electricity', 'supply'],
  band: ['disconnected', 'disconnection'],
  بجلی: ['electricity', 'lesco', 'disco'],
  بل: ['bill', 'payable'],
  شکایت: ['complaint'],
  جرمانہ: ['surcharge', 'late', 'penalty'],
};

/**
 * Unicode-aware tokenizer supporting English, Roman Urdu, and Urdu script.
 */
export function tokenize(text: string): string[] {
  const normalized = normalizeForSearch(text).toLowerCase();
  const raw = normalized.match(/[\p{L}\p{N}]+/gu) ?? [];
  return raw.filter((w) => w.length > 1 && !STOPWORDS.has(w));
}

function expandQueryTokens(tokens: string[]): string[] {
  const expanded = new Set<string>(tokens);
  for (const t of tokens) {
    const syns = SYNONYMS[t];
    if (syns) {
      for (const s of syns) expanded.add(s);
    }
  }
  return Array.from(expanded);
}

function editDistanceOne(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let diffs = 0;
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++;
      j++;
    } else {
      diffs++;
      if (diffs > 1) return false;
      if (a.length > b.length) i++;
      else if (b.length > a.length) j++;
      else {
        i++;
        j++;
      }
    }
  }
  if (i < a.length || j < b.length) diffs++;
  return diffs <= 1;
}

function tokenMatchWeight(queryToken: string, docToken: string): number {
  if (queryToken === docToken) return 1.0;
  if (queryToken.length >= 3 && docToken.startsWith(queryToken)) return 0.75;
  if (queryToken.length >= 5 && editDistanceOne(queryToken, docToken)) return 0.6;
  return 0;
}

function scoreBm25(
  queryTokens: string[],
  chunks: Chunk[]
): Array<{ chunk: Chunk; score: number }> {
  if (chunks.length === 0 || queryTokens.length === 0) return [];

  const k1 = 1.5;
  const b = 0.75;
  const titleBoost = 2.0;

  const docTokenLists = chunks.map((c) => tokenize(c.text));
  const titleTokenLists = chunks.map((c) => tokenize(c.title));
  const avgDl =
    docTokenLists.reduce((sum, list) => sum + list.length, 0) / chunks.length || 1;

  const dfMap = new Map<string, number>();
  for (const qt of queryTokens) {
    let df = 0;
    for (let i = 0; i < chunks.length; i++) {
      const matched =
        docTokenLists[i].some((dt) => tokenMatchWeight(qt, dt) > 0) ||
        titleTokenLists[i].some((tt) => tokenMatchWeight(qt, tt) > 0);
      if (matched) df += 1;
    }
    dfMap.set(qt, df);
  }

  const N = chunks.length;

  return chunks
    .map((chunk, idx) => {
      const docTokens = docTokenLists[idx];
      const titleTokens = titleTokenLists[idx];
      const dl = docTokens.length || 1;

      let totalScore = 0;

      for (const qt of queryTokens) {
        const df = dfMap.get(qt) ?? 0;
        if (df === 0) continue;

        const idf = Math.log((N - df + 0.5) / (df + 0.5) + 1);

        let tf = 0;
        for (const dt of docTokens) {
          tf += tokenMatchWeight(qt, dt);
        }
        for (const tt of titleTokens) {
          tf += tokenMatchWeight(qt, tt) * titleBoost;
        }

        if (tf > 0) {
          const tfNorm = (tf * (k1 + 1)) / (tf + k1 * (1 - b + b * (dl / avgDl)));
          totalScore += idf * tfNorm;
        }
      }

      return { chunk, score: Number(totalScore.toFixed(4)) };
    })
    .filter((item) => item.score >= MIN_SCORE)
    .sort((a, bItem) => bItem.score - a.score);
}

function formatCitation(chunk: Chunk): string {
  const pageLabel =
    chunk.pageStart === chunk.pageEnd
      ? `p. ${chunk.pageStart}`
      : `pp. ${chunk.pageStart}-${chunk.pageEnd}`;
  return `${chunk.title}, ${pageLabel}`;
}

/**
 * In-process retrieval helper usable by API routes and Member A's Q&A route without HTTP.
 */
export async function retrieve(
  rawInput: Partial<RetrieveRequest> & { query: string }
): Promise<RetrieveResponse> {
  const start = Date.now();
  const parsed = RetrieveRequestSchema.parse(rawInput);

  const candidates: Chunk[] = [];

  if (parsed.scope === 'document' || parsed.scope === 'both') {
    if (parsed.docId) {
      const stored = await getStore().getDocument(parsed.docId);
      if (!stored) {
        throw new DocNotFoundError(parsed.docId);
      }
      candidates.push(...stored.chunks);
    } else if (parsed.scope === 'document') {
      throw new DocNotFoundError('');
    }
  }

  if (parsed.scope === 'kb' || parsed.scope === 'both') {
    candidates.push(...getKbChunks());
  }

  const queryTokens = expandQueryTokens(tokenize(parsed.query));
  const ranked = scoreBm25(queryTokens, candidates);

  // Optional embeddings re-rank hook (skipped silently if EMBEDDINGS_PROVIDER is unset)
  const { embeddingsProvider } = getEnvConfig();
  if (embeddingsProvider && ranked.length > 1) {
    // Reserved for optional external embeddings re-ranking when enabled.
  }

  const results: RetrieveResultItem[] = ranked
    .slice(0, parsed.topK)
    .map(({ chunk, score }) => ({
      chunkId: chunk.id,
      source: chunk.source,
      title: chunk.title,
      pageStart: chunk.pageStart,
      pageEnd: chunk.pageEnd,
      score,
      text: chunk.text,
      citation: formatCitation(chunk),
      ...(chunk.sourceUrl ? { sourceUrl: chunk.sourceUrl } : {}),
      ...(chunk.sourceDate ? { sourceDate: chunk.sourceDate } : {}),
    }));

  return {
    results,
    noRelevantResults: results.length === 0,
    queryMs: Math.max(0, Date.now() - start),
  };
}
