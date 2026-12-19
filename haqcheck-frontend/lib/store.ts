import { createClient } from 'redis';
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

export interface RedisClientLike {
  isOpen: boolean;
  on(event: string, listener: (err: unknown) => void): unknown;
  connect(): Promise<unknown>;
  set(key: string, value: string, options?: { EX?: number }): Promise<unknown>;
  get(key: string): Promise<string | null>;
}

export type RedisClientFactory = (options: { url: string }) => RedisClientLike;

export const TTL_SECONDS = 60 * 60 * 24; // 24 hours

interface MemoryEntry {
  value: StoredDocument;
  expiresAt: number;
}

const globalForStore = globalThis as unknown as {
  __haqcheckMemStore?: Map<string, MemoryEntry>;
  __haqcheckMemWarned?: boolean;
  __haqcheckRedisClient?: RedisClientLike;
  __haqcheckRedisUrl?: string;
  __haqcheckRedisConnectPromise?: Promise<void> | null;
};

function getMemoryMap(): Map<string, MemoryEntry> {
  if (!globalForStore.__haqcheckMemStore) {
    globalForStore.__haqcheckMemStore = new Map<string, MemoryEntry>();
  }
  return globalForStore.__haqcheckMemStore;
}

export class InMemoryStore implements Store {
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

export class UpstashKvStore implements Store {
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

function sanitizeRedisErrorCode(err: unknown): string {
  if (err && typeof err === 'object') {
    const rec = err as { code?: unknown; name?: unknown };
    if (typeof rec.code === 'string' && rec.code) return rec.code;
    if (typeof rec.name === 'string' && rec.name) return rec.name;
  }
  return 'RedisError';
}

export class RedisStore implements Store {
  constructor(
    private readonly redisUrl: string,
    private readonly clientFactory: RedisClientFactory = (opts) =>
      createClient(opts) as unknown as RedisClientLike
  ) {}

  private keyFor(docId: string): string {
    return `haqcheck:doc:${docId}`;
  }

  private async getClient(): Promise<RedisClientLike> {
    if (
      !globalForStore.__haqcheckRedisClient ||
      globalForStore.__haqcheckRedisUrl !== this.redisUrl
    ) {
      const client = this.clientFactory({ url: this.redisUrl });
      client.on('error', (err: unknown) => {
        console.error(`[store] Redis client error (${sanitizeRedisErrorCode(err)})`);
      });
      globalForStore.__haqcheckRedisClient = client;
      globalForStore.__haqcheckRedisUrl = this.redisUrl;
      globalForStore.__haqcheckRedisConnectPromise = null;
    }

    const client = globalForStore.__haqcheckRedisClient;
    if (!client.isOpen) {
      if (!globalForStore.__haqcheckRedisConnectPromise) {
        globalForStore.__haqcheckRedisConnectPromise = client
          .connect()
          .then(() => undefined)
          .catch((err: unknown) => {
            globalForStore.__haqcheckRedisConnectPromise = null;
            throw new Error(
              `Redis connection failed (${sanitizeRedisErrorCode(err)}).`
            );
          });
      }
      await globalForStore.__haqcheckRedisConnectPromise;
    }

    return client;
  }

  async saveDocument(docId: string, doc: StoredDocument): Promise<void> {
    try {
      const client = await this.getClient();
      await client.set(this.keyFor(docId), JSON.stringify(doc), {
        EX: TTL_SECONDS,
      });
    } catch (err) {
      throw new Error(
        `Document storage write failed (${sanitizeRedisErrorCode(err)}).`
      );
    }
  }

  async getDocument(docId: string): Promise<StoredDocument | null> {
    try {
      const client = await this.getClient();
      const raw = await client.get(this.keyFor(docId));
      if (!raw) return null;
      return JSON.parse(raw) as StoredDocument;
    } catch (err) {
      throw new Error(
        `Document storage read failed (${sanitizeRedisErrorCode(err)}).`
      );
    }
  }
}

export function getStore(redisFactory?: RedisClientFactory): Store {
  const { kvRestApiUrl, kvRestApiToken, redisUrl } = getEnvConfig();

  if (kvRestApiUrl && kvRestApiToken) {
    return new UpstashKvStore(kvRestApiUrl, kvRestApiToken);
  }

  if (redisUrl) {
    return new RedisStore(redisUrl, redisFactory);
  }

  if (!globalForStore.__haqcheckMemWarned) {
    globalForStore.__haqcheckMemWarned = true;
    console.warn(
      '[store] Using in-memory store (local dev only; serverless instances do not share memory).'
    );
  }
  return new InMemoryStore();
}
