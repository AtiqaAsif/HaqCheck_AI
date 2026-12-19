# Member C Build Status (`docs/C_STATUS.md`)

Audit against the HaqCheck AI Member C Build Checklist (C1–C6).

| Item | Status | Evidence / Notes |
| --- | --- | --- |
| **C1. Repo, env, deployment** | PARTIAL (live deploy blocked) | `.editorconfig`, `LICENSE`, `.github/pull_request_template.md`, `.env.example`, `vercel.json`, `docs/CONTRACT.md`, `app/api/health/route.ts` (`env: { llm, storage }`). Live Vercel deploy pending team Vercel auth/env vars. |
| **C2. Upload API (`POST /api/upload`)** | DONE | `app/api/upload/route.ts`, `lib/extract.ts`, `lib/text-cleaning.ts` (`normalizeForSearch`), `lib/vision.ts` (Urdu/English prompt, 2x retry), `lib/store.ts` (KV REST > `REDIS_URL` via `redis` > in-memory, 24h TTL). |
| **C3. Chunking, KB, Retrieval** | DONE | `lib/chunking.ts` (Urdu `۔`/`؟` terminators), `scripts/build-kb.ts` (`sourceUrl`/`sourceDate`), `lib/retrieve.ts` (Unicode/Urdu BM25 tokenizer, `noRelevantResults`, in-process `retrieve()`), `app/api/retrieve/route.ts`, `app/api/documents/[docId]/route.ts`. |
| **C4. Sample-document safety net** | DONE | `samples/electricity-bill.txt`, `samples/tenancy-contract.txt`, `scripts/build-samples.ts`, `app/api/samples/route.ts`, `app/api/samples/[id]/route.ts` (zero live OCR/LLM calls). |
| **C5. Integration & hardening** | PARTIAL | Rate limiting, CORS, filename sanitization, no-secret logging implemented. Live-URL incognito check pending Vercel deploy. |
| **C6. Docs & submission** | DONE | `README.md`, `SUBMISSION.md`, `docs/architecture.md`, `docs/architecture.svg` (includes Member A LLM & `/samples` bypass). |
