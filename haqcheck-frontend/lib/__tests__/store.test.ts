import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getStore,
  InMemoryStore,
  RedisClientFactory,
  RedisClientLike,
  RedisStore,
  StoredDocument,
  TTL_SECONDS,
  UpstashKvStore,
} from '../store';

function makeSampleDoc(docId = 'doc_redis_1'): StoredDocument {
  return {
    meta: {
      docId,
      filename: 'bill.pdf',
      mimeType: 'application/pdf',
      pageCount: 1,
      pages: [{ page: 1, text: 'Total PKR 8450', source: 'text', charCount: 14 }],
      text: '[[PAGE 1]]\nTotal PKR 8450',
      chunkCount: 1,
      warnings: [],
      truncated: false,
      createdAt: '2026-12-19T00:00:00.000Z',
    },
    chunks: [
      {
        id: `${docId}_chunk_0`,
        docId,
        source: 'document',
        title: 'bill.pdf',
        pageStart: 1,
        pageEnd: 1,
        text: 'Total PKR 8450',
        ordinal: 0,
      },
    ],
  };
}

function resetGlobalRedisCache() {
  const g = globalThis as unknown as Record<string, unknown>;
  delete g.__haqcheckRedisClient;
  delete g.__haqcheckRedisUrl;
  delete g.__haqcheckRedisConnectPromise;
}

test('RedisStore connects lazily once, caches client on globalThis, sets 24h EX TTL, and parses JSON', async () => {
  resetGlobalRedisCache();

  const backing = new Map<string, { value: string; ex?: number }>();
  let connectCount = 0;
  let createCount = 0;
  let errorListenerAttached = false;

  const fakeClient: RedisClientLike = {
    isOpen: false,
    on(event: string) {
      if (event === 'error') errorListenerAttached = true;
      return this;
    },
    async connect() {
      connectCount += 1;
      this.isOpen = true;
    },
    async set(key: string, value: string, options?: { EX?: number }) {
      backing.set(key, { value, ex: options?.EX });
      return 'OK';
    },
    async get(key: string) {
      return backing.get(key)?.value ?? null;
    },
  };

  const factory: RedisClientFactory = () => {
    createCount += 1;
    return fakeClient;
  };

  const store = new RedisStore('redis://user:secretpass@localhost:6379', factory);
  assert.equal(createCount, 0, 'does not connect at construction time');

  const doc = makeSampleDoc('doc_r1');
  await store.saveDocument('doc_r1', doc);

  assert.equal(createCount, 1);
  assert.equal(connectCount, 1);
  assert.equal(errorListenerAttached, true);
  assert.equal(backing.get('haqcheck:doc:doc_r1')?.ex, TTL_SECONDS);
  assert.equal(TTL_SECONDS, 86400);

  // Second operation reuses cached warm connection without reconnecting
  const loaded = await store.getDocument('doc_r1');
  assert.equal(createCount, 1);
  assert.equal(connectCount, 1);
  assert.deepEqual(loaded, doc);

  const missing = await store.getDocument('doc_missing');
  assert.equal(missing, null);
});

test('RedisStore throws sanitized error without leaking REDIS_URL or password on connection failure', async () => {
  resetGlobalRedisCache();
  const secretUrl = 'redis://default:superSecretPassword123@redis.example.com:6379';

  const failingClient: RedisClientLike = {
    isOpen: false,
    on() {
      return this;
    },
    async connect() {
      const err = new Error(`connect ECONNREFUSED ${secretUrl}`) as Error & { code: string };
      err.code = 'ECONNREFUSED';
      throw err;
    },
    async set() {
      throw new Error('unreachable');
    },
    async get() {
      throw new Error('unreachable');
    },
  };

  const store = new RedisStore(secretUrl, () => failingClient);

  await assert.rejects(
    () => store.saveDocument('doc_fail', makeSampleDoc('doc_fail')),
    (err: unknown) => {
      assert.ok(err instanceof Error);
      assert.ok(!err.message.includes('superSecretPassword123'));
      assert.ok(!err.message.includes('redis://'));
      return true;
    }
  );
});

test('getStore follows priority: KV REST > REDIS_URL > InMemoryStore', () => {
  const prevKvUrl = process.env.KV_REST_API_URL;
  const prevKvToken = process.env.KV_REST_API_TOKEN;
  const prevRedis = process.env.REDIS_URL;

  try {
    process.env.KV_REST_API_URL = 'https://kv.example.com';
    process.env.KV_REST_API_TOKEN = 'tok_123';
    process.env.REDIS_URL = 'redis://localhost:6379';
    assert.ok(getStore() instanceof UpstashKvStore);

    delete process.env.KV_REST_API_URL;
    delete process.env.KV_REST_API_TOKEN;
    process.env.REDIS_URL = 'redis://localhost:6379';
    assert.ok(getStore() instanceof RedisStore);

    delete process.env.REDIS_URL;
    assert.ok(getStore() instanceof InMemoryStore);
  } finally {
    if (prevKvUrl !== undefined) process.env.KV_REST_API_URL = prevKvUrl;
    else delete process.env.KV_REST_API_URL;
    if (prevKvToken !== undefined) process.env.KV_REST_API_TOKEN = prevKvToken;
    else delete process.env.KV_REST_API_TOKEN;
    if (prevRedis !== undefined) process.env.REDIS_URL = prevRedis;
    else delete process.env.REDIS_URL;
  }
});
