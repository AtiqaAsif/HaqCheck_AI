import { Chunk, DocumentGetResponse } from './contracts';
import { getEnvConfig } from './env';

export interface StoredDocument {
  meta: DocumentGetResponse;
  chunks: Chunk[];
}

export interface Store {
  saveDocument(docId: string, doc: StoredDocument): Promise<void>;
  getDocument(docId: string): Promise<StoredDocument | null>;
}

const TTL_SECONDS = 60 * 60 * 24; // 24 hours

interface MemoryEntry {
  value: StoredDocument;
  expiresAt: number;
}

const globalForStore = globalThis as unknown as {
  __haqcheckMemStore?: Map<string, MemoryEntry>;
};

function getMemoryMap(): Map<string, MemoryEntry> {
  if (!globalForStore.__haqcheckMemStore) {
    globalForStore.__haqcheckMemStore = new Map<string, MemoryEntry>();
  }
  return globalForStore.__haqcheckMemStore;
}

class InMemoryStore implements Store {
  async saveDocument(docId: string, doc: StoredDocument): Promise<void> {
    getMemoryMap().set(docId, {
      value: doc,
      expiresAt: Date.now() + TTL_SECONDS * 1000,
    });
  }

  async getDocument(docId: string): Promise<StoredDocument | null> {
    const map = getMemoryMap();
    const entry = map.get(docId);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      map.delete(docId);
      return null;
    }
    return entry.value;
  }
}

class UpstashKvStore implements Store {
  constructor(
    private readonly baseUrl: string,
    private readonly token: string
  ) {}

  private keyFor(docId: string): string {
    return `haqcheck:doc:${docId}`;
  }

  async saveDocument(docId: string, doc: StoredDocument): Promise<void> {
    const url = `${this.baseUrl.replace(/\/$/, '')}/set/${encodeURIComponent(this.keyFor(docId))}?EX=${TTL_SECONDS}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(doc),
    });

    if (!res.ok) {
      throw new Error(`KV store write failed with status ${res.status}`);
    }
  }

  async getDocument(docId: string): Promise<StoredDocument | null> {
    const url = `${this.baseUrl.replace(/\/$/, '')}/get/${encodeURIComponent(this.keyFor(docId))}`;
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${this.token}`,
      },
    });

    if (!res.ok) {
      throw new Error(`KV store read failed with status ${res.status}`);
    }

    const payload = (await res.json()) as { result?: string | StoredDocument | null };
    if (!payload.result) return null;
    if (typeof payload.result === 'string') {
      return JSON.parse(payload.result) as StoredDocument;
    }
    return payload.result;
  }
}

export function getStore(): Store {
  const { kvRestApiUrl, kvRestApiToken } = getEnvConfig();
  if (kvRestApiUrl && kvRestApiToken) {
    return new UpstashKvStore(kvRestApiUrl, kvRestApiToken);
  }
  return new InMemoryStore();
}
