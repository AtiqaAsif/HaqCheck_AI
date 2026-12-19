import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  ApiErrorSchema,
  DocumentGetResponseSchema,
  HealthResponseSchema,
  RetrieveResponseSchema,
  SamplesListResponseSchema,
  UploadResponseSchema,
} from '../lib/contracts';

const BASE_URL = process.env.TEST_BASE_URL || 'http://127.0.0.1:3000';
const FIXTURES_DIR = path.resolve(process.cwd(), '..', 'test', 'fixtures');

async function uploadFixture(filename: string, mimeType: string) {
  const filePath = path.join(FIXTURES_DIR, filename);
  const bytes = fs.readFileSync(filePath);
  const form = new FormData();
  form.append('file', new Blob([bytes], { type: mimeType }), filename);

  const res = await fetch(`${BASE_URL}/api/upload`, {
    method: 'POST',
    body: form,
  });
  const json = await res.json();
  return { status: res.status, json };
}

async function main() {
  console.log(`[integration] Testing against ${BASE_URL}`);

  // 1. Health check
  const healthRes = await fetch(`${BASE_URL}/api/health`);
  assert.equal(healthRes.status, 200, 'GET /api/health status');
  const health = HealthResponseSchema.parse(await healthRes.json());
  assert.equal(health.ok, true);
  console.log('✔ GET /api/health passed');
  const hasVisionProvider = health.env.llm;

  // 2a. Multi-page PDF
  const resA = await uploadFixture('a-multipage-text.pdf', 'application/pdf');
  assert.equal(resA.status, 200, 'fixture (a) status');
  const docA = UploadResponseSchema.parse(resA.json);
  assert.equal(docA.pageCount, 3, 'fixture (a) pageCount === 3');
  assert.ok(docA.text.includes('[[PAGE 1]]'));
  assert.ok(docA.text.includes('[[PAGE 2]]'));
  assert.ok(docA.text.includes('[[PAGE 3]]'));
  assert.ok(!docA.text.includes('HAQCHECK TEST DOCUMENT'), 'repeated header stripped');
  assert.ok(!docA.text.includes('Confidential - Standard Footer'), 'repeated footer stripped');
  console.log(`✔ POST /api/upload fixture (a) passed (docId=${docA.docId})`);

  // 2b. Scanned/image-only PDF
  const resB = await uploadFixture('b-scanned-image-only.pdf', 'application/pdf');
  if (hasVisionProvider) {
    assert.equal(resB.status, 200, 'fixture (b) status');
    const docB = UploadResponseSchema.parse(resB.json);
    assert.equal(docB.pageCount, 1);
    assert.ok(docB.chunkCount > 0, 'scanned PDF extraction must produce searchable text');
    assert.equal(docB.pages[0].source, 'vision');
    console.log('✔ POST /api/upload fixture (b) passed');
  } else {
    assert.equal(resB.status, 422, 'fixture (b) rejects when no text can be extracted');
    const errB = ApiErrorSchema.parse(resB.json);
    assert.equal(errB.error.code, 'NO_TEXT_EXTRACTED');
    console.log('✔ POST /api/upload fixture (b) missing provider handled');
  }

  // 2c. PNG image
  const resC = await uploadFixture('c-text-photo.png', 'image/png');
  if (hasVisionProvider) {
    assert.equal(resC.status, 422, 'fixture (c) has no readable text');
    const errC = ApiErrorSchema.parse(resC.json);
    assert.equal(errC.error.code, 'IMAGE_TEXT_NOT_FOUND');
    console.log('✔ POST /api/upload fixture (c) empty image rejected');
  } else {
    assert.equal(resC.status, 503, 'fixture (c) reports missing vision provider');
    const errC = ApiErrorSchema.parse(resC.json);
    assert.equal(errC.error.code, 'VISION_NOT_CONFIGURED');
    console.log('✔ POST /api/upload fixture (c) missing provider handled');
  }

  // 2d. Plain .txt
  const resD = await uploadFixture('d-plain-text.txt', 'text/plain');
  assert.equal(resD.status, 200, 'fixture (d) status');
  const docD = UploadResponseSchema.parse(resD.json);
  assert.equal(docD.pageCount, 1);
  assert.ok(docD.text.includes('Payment Terms'), 'hyphenation fixed');
  console.log('✔ POST /api/upload fixture (d) passed');

  // 2e. Corrupt PDF -> 422
  const resE = await uploadFixture('e-corrupt.pdf', 'application/pdf');
  assert.equal(resE.status, 422, 'fixture (e) status 422');
  const errE = ApiErrorSchema.parse(resE.json);
  assert.ok(!errE.error.message.includes('at '), 'no stack trace in 422');
  console.log('✔ POST /api/upload fixture (e) 422 passed');

  // 2f. Oversize -> 413
  const resF = await uploadFixture('f-oversize.txt', 'text/plain');
  assert.equal(resF.status, 413, 'fixture (f) status 413');
  ApiErrorSchema.parse(resF.json);
  console.log('✔ POST /api/upload fixture (f) 413 passed');

  // 2g. Unsupported MIME -> 415
  const resG = await uploadFixture('g-unsupported.csv', 'text/csv');
  assert.equal(resG.status, 415, 'fixture (g) status 415');
  ApiErrorSchema.parse(resG.json);
  console.log('✔ POST /api/upload fixture (g) 415 passed');

  // 3. GET /api/documents/:docId
  const getDocRes = await fetch(`${BASE_URL}/api/documents/${docA.docId}`);
  assert.equal(getDocRes.status, 200);
  DocumentGetResponseSchema.parse(await getDocRes.json());
  console.log('✔ GET /api/documents/:docId passed');

  const missingDocRes = await fetch(`${BASE_URL}/api/documents/doc_missing_999`);
  assert.equal(missingDocRes.status, 404);
  const missingErr = ApiErrorSchema.parse(await missingDocRes.json());
  assert.equal(missingErr.error.code, 'DOC_NOT_FOUND');
  console.log('✔ GET /api/documents/missing 404 passed');

  // 4. Retrieval check on fixture (a) page 3
  const retDocRes = await fetch(`${BASE_URL}/api/retrieve`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      query: 'NEPRA tariff adjustment clause 42',
      docId: docA.docId,
      scope: 'document',
      topK: 3,
    }),
  });
  assert.equal(retDocRes.status, 200);
  const retDoc = RetrieveResponseSchema.parse(await retDocRes.json());
  assert.ok(retDoc.results.length >= 1, 'at least 1 result from page 3');
  assert.ok(
    retDoc.results[0].pageStart <= 3 && 3 <= retDoc.results[0].pageEnd,
    `expected page 3 in range [${retDoc.results[0].pageStart}, ${retDoc.results[0].pageEnd}]`
  );
  assert.ok(
    retDoc.results[0].citation.includes('a-multipage-text.pdf') &&
      (retDoc.results[0].citation.includes('p. 3') ||
        retDoc.results[0].citation.includes('pp. 1-3')),
    `unexpected citation: ${retDoc.results[0].citation}`
  );
  console.log(`✔ POST /api/retrieve page 3 citation passed (${retDoc.results[0].citation})`);

  // 5. Empty KB check (placeholder content is not treated as verified guidance)
  const retKbRes = await fetch(`${BASE_URL}/api/retrieve`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      query: '118 helpline DISCO',
      scope: 'kb',
      topK: 3,
    }),
  });
  assert.equal(retKbRes.status, 200);
  const retKb = RetrieveResponseSchema.parse(await retKbRes.json());
  assert.equal(retKb.noRelevantResults, true);
  assert.equal(retKb.results.length, 0);
  console.log('✔ POST /api/retrieve empty KB returns no relevant results');

  // 6. Unknown docId -> 404
  const retMissing = await fetch(`${BASE_URL}/api/retrieve`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: 'tariff', docId: 'doc_unknown_404', scope: 'document' }),
  });
  assert.equal(retMissing.status, 404);
  const retMissingErr = ApiErrorSchema.parse(await retMissing.json());
  assert.equal(retMissingErr.error.code, 'DOC_NOT_FOUND');
  console.log('✔ POST /api/retrieve unknown docId 404 passed');

  // 7. Bad validation -> 400
  const retBad = await fetch(`${BASE_URL}/api/retrieve`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: '' }),
  });
  assert.equal(retBad.status, 400);
  ApiErrorSchema.parse(await retBad.json());
  console.log('✔ POST /api/retrieve validation 400 passed');

  // 8. Irrelevant query -> noRelevantResults: true
  const retIrrelevant = await fetch(`${BASE_URL}/api/retrieve`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      query: 'quantum astrophysics supernova',
      docId: docA.docId,
      scope: 'document',
    }),
  });
  assert.equal(retIrrelevant.status, 200);
  const retIrrParsed = RetrieveResponseSchema.parse(await retIrrelevant.json());
  assert.equal(retIrrParsed.noRelevantResults, true);
  console.log('✔ POST /api/retrieve irrelevant query noRelevantResults passed');

  // 9. Samples safety net (GET /api/samples + POST /api/samples/:id + retrieve)
  const samplesRes = await fetch(`${BASE_URL}/api/samples`);
  assert.equal(samplesRes.status, 200);
  const samplesList = SamplesListResponseSchema.parse(await samplesRes.json());
  assert.ok(samplesList.samples.length >= 1, 'at least 1 sample available');

  const loadSampleRes = await fetch(`${BASE_URL}/api/samples/electricity-bill`, {
    method: 'POST',
  });
  assert.equal(loadSampleRes.status, 200);
  const sampleDoc = UploadResponseSchema.parse(await loadSampleRes.json());
  assert.equal(sampleDoc.docId, 'sample_electricity-bill');

  const retSampleRes = await fetch(`${BASE_URL}/api/retrieve`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      query: 'late payment surcharge',
      docId: sampleDoc.docId,
      scope: 'document',
    }),
  });
  assert.equal(retSampleRes.status, 200);
  const retSample = RetrieveResponseSchema.parse(await retSampleRes.json());
  assert.equal(retSample.noRelevantResults, false);
  assert.ok(retSample.results.length >= 1);
  console.log('✔ GET /api/samples + POST /api/samples/electricity-bill + retrieve passed');

  console.log('[integration] ALL CHECKS PASSED');
}

main().catch((err) => {
  console.error('[integration] FAILED:', err);
  process.exit(1);
});
