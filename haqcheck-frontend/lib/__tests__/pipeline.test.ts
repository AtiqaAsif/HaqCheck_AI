import assert from 'node:assert/strict';
import test from 'node:test';
import { chunkDocument } from '../chunking';
import { RetrieveRequestSchema } from '../contracts';
import { DocNotFoundError, retrieve } from '../retrieve';
import { getStore } from '../store';
import {
  cleanPageText,
  formatCanonicalText,
  normalizeForSearch,
  removeRepeatedHeadersFooters,
} from '../text-cleaning';

test('cleanPageText strips null bytes, fixes hyphenation, and collapses blank lines', () => {
  const dirty = 'Pay-\nment\0 terms\r\n\r\n\r\n\r\nSecond para.';
  const cleaned = cleanPageText(dirty);
  assert.equal(cleaned, 'Payment terms\n\nSecond para.');
});

test('removeRepeatedHeadersFooters strips lines on >50% of pages', () => {
  const pages = [
    'HEADER LINE\nBody page 1\nFOOTER LINE',
    'HEADER LINE\nBody page 2\nFOOTER LINE',
    'Unique header\nBody page 3\nFOOTER LINE',
  ];
  const result = removeRepeatedHeadersFooters(pages);
  assert.equal(result[0], 'Body page 1');
  assert.equal(result[1], 'Body page 2');
  assert.equal(result[2], 'Unique header\nBody page 3');
});

test('formatCanonicalText emits 1-indexed contiguous [[PAGE N]] markers', () => {
  const text = formatCanonicalText([
    { page: 1, text: 'First' },
    { page: 2, text: 'Second' },
    { page: 3, text: 'Third' },
  ]);
  assert.equal(text, '[[PAGE 1]]\nFirst\n[[PAGE 2]]\nSecond\n[[PAGE 3]]\nThird');
});

test('chunkDocument handles empty, short, multi-page, and huge single-paragraph inputs', () => {
  assert.deepEqual(
    chunkDocument({ docId: 'd0', source: 'document', title: 'Empty', pages: [{ page: 1, text: '   ' }] }),
    []
  );

  const short = chunkDocument({
    docId: 'd1',
    source: 'document',
    title: 'Short',
    pages: [{ page: 1, text: 'Hello world.' }],
  });
  assert.equal(short.length, 1);
  assert.equal(short[0].pageStart, 1);
  assert.equal(short[0].pageEnd, 1);
  assert.equal(short[0].ordinal, 0);

  // Huge single paragraph > targetChars (use smaller targetChars=120, overlapChars=30 for test)
  const hugePara = Array.from(
    { length: 10 },
    (_, i) => `Sentence number ${i + 1} explains consumer billing rights clearly.`
  ).join(' ');
  const hugeChunks = chunkDocument({
    docId: 'd2',
    source: 'document',
    title: 'Huge',
    pages: [
      { page: 1, text: hugePara },
      { page: 2, text: 'Final page summary.' },
    ],
    targetChars: 140,
    overlapChars: 40,
  });

  assert.ok(hugeChunks.length >= 3);
  for (let i = 0; i < hugeChunks.length; i++) {
    assert.equal(hugeChunks[i].ordinal, i);
    assert.ok(hugeChunks[i].pageStart >= 1);
    assert.ok(hugeChunks[i].pageEnd >= hugeChunks[i].pageStart);
    // Ensure no mid-word split at boundaries
    assert.ok(!hugeChunks[i].text.startsWith(' ') && !hugeChunks[i].text.endsWith(' '));
  }
  assert.equal(hugeChunks[hugeChunks.length - 1].pageEnd, 2);
});

test('retrieve ranks document chunks, leaves the empty KB ungrounded, and rejects unknown docId', async () => {
  const docId = 'doc_unit_test_1';
  const pages = [
    { page: 1, text: 'General consumer account details and address.' },
    { page: 2, text: 'Meter reading history for summer months.' },
    { page: 3, text: 'NEPRA tariff adjustment clause 42 applies to residential slabs.' },
  ];
  const chunks = chunkDocument({
    docId,
    source: 'document',
    title: 'TestBill.pdf',
    pages,
    targetChars: 80,
    overlapChars: 10,
  });

  await getStore().saveDocument(docId, {
    meta: {
      docId,
      filename: 'TestBill.pdf',
      mimeType: 'application/pdf',
      pageCount: 3,
      pages: pages.map((p) => ({ ...p, source: 'text', charCount: p.text.length })),
      text: formatCanonicalText(pages),
      chunkCount: chunks.length,
      warnings: [],
      truncated: false,
      createdAt: new Date().toISOString(),
    },
    chunks,
  });

  const docRes = await retrieve({
    query: 'NEPRA tariff adjustment clause 42',
    docId,
    scope: 'document',
    topK: 3,
  });
  assert.ok(docRes.results.length >= 1);
  assert.ok(docRes.results[0].pageStart <= 3 && 3 <= docRes.results[0].pageEnd);
  assert.equal(docRes.results[0].citation, 'TestBill.pdf, p. 3');

  const kbRes = await retrieve({
    query: '118 helpline DISCO',
    scope: 'kb',
    topK: 3,
  });
  assert.equal(kbRes.noRelevantResults, true);
  assert.deepEqual(kbRes.results, []);

  await assert.rejects(
    () => retrieve({ query: 'test', docId: 'doc_does_not_exist', scope: 'document' }),
    (err: unknown) => err instanceof DocNotFoundError
  );
});

test('RetrieveRequestSchema validates query, scope, and topK bounds', () => {
  assert.throws(() => RetrieveRequestSchema.parse({ query: '   ' }));
  assert.throws(() => RetrieveRequestSchema.parse({ query: 'ok', topK: 21 }));
  assert.throws(() => RetrieveRequestSchema.parse({ query: 'ok', scope: 'invalid' }));
  const valid = RetrieveRequestSchema.parse({ query: 'late surcharge' });
  assert.equal(valid.scope, 'both');
  assert.equal(valid.topK, 5);
});

test('normalizeForSearch normalizes Arabic/Urdu variants and digits without mutating stored text', () => {
  const original = 'بجلى كا بل نمبر ۱۲۳ اور ٥٦';
  const normalized = normalizeForSearch(original);
  assert.equal(normalized, 'بجلی کا بل نمبر 123 اور 56');
  assert.equal(original.includes('ي'), false); // original untouched
});

test('chunkDocument respects Urdu sentence terminators (۔ and ؟)', () => {
  const urduText =
    'آپ کا بجلی کا بل مقررہ تاریخ تک ادا کرنا ضروری ہے۔ اگر ادائیگی تاخیر سے ہو تو جرمانہ لاگو ہوگا؟ مزید معلومات کے لیے ہیلپ لائن پر رابطہ کریں۔';
  const chunks = chunkDocument({
    docId: 'd_urdu',
    source: 'document',
    title: 'UrduBill.txt',
    pages: [{ page: 1, text: urduText }],
    targetChars: 75,
    overlapChars: 15,
  });
  assert.ok(chunks.length >= 2);
});

test('retrieve supports Urdu queries and signals noRelevantResults for irrelevant queries', async () => {
  const docId = 'doc_urdu_retrieve';
  const pages = [
    { page: 1, text: 'بجلی کا بل اور لیٹ سرچارج کی تفصیل یہاں درج ہے۔' },
  ];
  const chunks = chunkDocument({
    docId,
    source: 'document',
    title: 'UrduNotice.txt',
    pages,
  });
  await getStore().saveDocument(docId, {
    meta: {
      docId,
      filename: 'UrduNotice.txt',
      mimeType: 'text/plain',
      pageCount: 1,
      pages: [{ page: 1, text: pages[0].text, source: 'text', charCount: pages[0].text.length }],
      text: formatCanonicalText(pages),
      chunkCount: chunks.length,
      warnings: [],
      truncated: false,
      createdAt: new Date().toISOString(),
    },
    chunks,
  });

  const urduRes = await retrieve({ query: 'بجلی کا بل', docId, scope: 'document' });
  assert.equal(urduRes.noRelevantResults, false);
  assert.ok(urduRes.results.length >= 1);

  const irrelevantRes = await retrieve({
    query: 'quantum astrophysics supernova',
    docId,
    scope: 'document',
  });
  assert.equal(irrelevantRes.noRelevantResults, true);
  assert.equal(irrelevantRes.results.length, 0);
});
