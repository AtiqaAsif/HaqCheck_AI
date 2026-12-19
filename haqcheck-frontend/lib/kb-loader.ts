import kbIndex from './kb-index.json';
import { Chunk } from './contracts';

let cachedKbChunks: Chunk[] | null = null;

/**
 * Loads and caches the prebuilt KB chunk index at module scope.
 */
export function getKbChunks(): Chunk[] {
  if (!cachedKbChunks) {
    cachedKbChunks = (kbIndex.chunks ?? []) as Chunk[];
  }
  return cachedKbChunks;
}
