import { Chunk, ChunkSource } from './contracts';

export interface ChunkInput {
  docId: string;
  source: ChunkSource;
  title: string;
  pages: Array<{ page: number; text: string }>;
  targetChars?: number;
  overlapChars?: number;
  sourceUrl?: string;
  sourceDate?: string;
}

interface TextUnit {
  page: number;
  text: string;
  separator: string;
}

function splitLongText(text: string, maxChars: number): string[] {
  if (text.length <= maxChars) return [text];

  // Try sentence boundaries first (including Urdu full stop '۔' and question mark '؟')
  const sentences = text.split(/(?<=[.!?۔؟])\s+/).filter(Boolean);
  if (sentences.length > 1) {
    const out: string[] = [];
    let current = '';
    for (const s of sentences) {
      if (s.length > maxChars) {
        if (current) {
          out.push(current);
          current = '';
        }
        out.push(...splitByWords(s, maxChars));
      } else if (!current) {
        current = s;
      } else if (current.length + 1 + s.length <= maxChars) {
        current += ' ' + s;
      } else {
        out.push(current);
        current = s;
      }
    }
    if (current) out.push(current);
    return out;
  }

  return splitByWords(text, maxChars);
}

function splitByWords(text: string, maxChars: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const out: string[] = [];
  let current = '';

  for (const w of words) {
    if (!current) {
      current = w;
    } else if (current.length + 1 + w.length <= maxChars) {
      current += ' ' + w;
    } else {
      out.push(current);
      current = w;
    }
  }
  if (current) out.push(current);
  return out;
}

/**
 * Splits page-marked text into overlapping chunks (~800 tokens / 3200 chars,
 * ~100 tokens / 400 chars overlap) on paragraph then sentence boundaries,
 * never mid-word, and tracking exact pageStart / pageEnd.
 */
export function chunkDocument(input: ChunkInput): Chunk[] {
  const targetChars = input.targetChars ?? 3200;
  const overlapChars = Math.min(input.overlapChars ?? 400, Math.floor(targetChars / 2));

  const units: TextUnit[] = [];

  for (const pageObj of input.pages) {
    const trimmedPage = pageObj.text.trim();
    if (!trimmedPage) continue;

    const paragraphs = trimmedPage.split(/\n{2,}/).filter((p) => p.trim().length > 0);
    for (const para of paragraphs) {
      const cleanPara = para.trim();
      if (cleanPara.length <= targetChars) {
        units.push({ page: pageObj.page, text: cleanPara, separator: '\n\n' });
      } else {
        const parts = splitLongText(cleanPara, targetChars);
        for (const part of parts) {
          units.push({ page: pageObj.page, text: part, separator: ' ' });
        }
      }
    }
  }

  if (units.length === 0) return [];

  const chunks: Chunk[] = [];
  let startIdx = 0;
  let ordinal = 0;

  while (startIdx < units.length) {
    let endIdx = startIdx;
    let charCount = units[startIdx].text.length;

    while (endIdx + 1 < units.length) {
      const next = units[endIdx + 1];
      const addedLen = next.separator.length + next.text.length;
      if (charCount + addedLen > targetChars) break;
      charCount += addedLen;
      endIdx += 1;
    }

    const slice = units.slice(startIdx, endIdx + 1);
    const chunkText = slice
      .map((u, idx) => (idx === 0 ? u.text : u.separator + u.text))
      .join('')
      .trim();

    const pageStart = slice[0].page;
    const pageEnd = slice[slice.length - 1].page;

    chunks.push({
      id: `${input.docId}_chunk_${ordinal}`,
      docId: input.docId,
      source: input.source,
      title: input.title,
      pageStart,
      pageEnd,
      text: chunkText,
      ordinal,
      ...(input.sourceUrl ? { sourceUrl: input.sourceUrl } : {}),
      ...(input.sourceDate ? { sourceDate: input.sourceDate } : {}),
    });
    ordinal += 1;

    if (endIdx >= units.length - 1) break;

    // Compute overlap start index from the end of the current slice
    let overlapLen = 0;
    let nextStart = endIdx + 1;
    for (let i = endIdx; i > startIdx; i--) {
      const uLen = units[i].text.length + units[i].separator.length;
      if (overlapLen + uLen > overlapChars) break;
      overlapLen += uLen;
      nextStart = i;
    }

    // Always advance at least 1 unit to guarantee termination
    startIdx = Math.max(nextStart, startIdx + 1);
  }

  return chunks;
}
