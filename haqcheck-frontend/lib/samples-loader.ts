import samplesIndex from './samples-index.json';
import { Chunk, PageInfo } from './contracts';

export interface PrecomputedSample {
  id: string;
  title: string;
  filename: string;
  mimeType: string;
  description: string;
  pageCount: number;
  pages: PageInfo[];
  text: string;
  chunks: Chunk[];
}

let cachedSamples: PrecomputedSample[] | null = null;

export function getPrecomputedSamples(): PrecomputedSample[] {
  if (!cachedSamples) {
    cachedSamples = (samplesIndex.samples ?? []) as PrecomputedSample[];
  }
  return cachedSamples;
}

export function getPrecomputedSampleById(id: string): PrecomputedSample | undefined {
  return getPrecomputedSamples().find((s) => s.id === id);
}
