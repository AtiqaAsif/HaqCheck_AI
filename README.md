# HaqCheck AI

Consumer document assistant for Pakistan — upload a bill, contract, or official notice, extract clean page-marked text, and retrieve grounded answers with page citations.

- **Repository**: https://github.com/AtiqaAsif/HaqCheck_AI
- **Live URL**: *Pending Vercel deployment (see [How to Deploy](#how-to-deploy))*

## Quick Start

```bash
git clone https://github.com/AtiqaAsif/HaqCheck_AI.git
cd HaqCheck_AI/haqcheck-frontend
npm install
cp .env.example .env.local
npm run kb:build
npm run dev
```

Open `http://localhost:3000` and verify `http://localhost:3000/api/health`.

## Environment Variables

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `GEMINI_API_KEY` | Optional* | — | Google Gemini API key for scanned PDF / image OCR fallback |
| `GEMINI_MODEL` | Optional | `gemini-2.5-flash` | Gemini model ID |
| `OPENAI_API_KEY` | Optional* | — | OpenAI API key (used if `GEMINI_API_KEY` is unset) |
| `OPENAI_MODEL` | Optional | `gpt-4o-mini` | OpenAI model ID |
| `KV_REST_API_URL` | Prod | — | Upstash / Vercel KV REST URL (24h document TTL) |
| `KV_REST_API_TOKEN` | Prod | — | Upstash / Vercel KV REST token |
| `REDIS_URL` | Prod* | — | Standard Redis URL (`node-redis`) used if KV REST is unset |
| `MAX_UPLOAD_MB` | Optional | `4` | Upload size limit in MB (Vercel body cap is ~4.5 MB) |
| `MAX_VISION_PAGES` | Optional | `10` | Max scanned PDF pages sent to vision per document |
| `MOCK_API` | Optional | `false` | Return fixture responses without calling external providers |
| `EMBEDDINGS_PROVIDER` | Optional | — | Optional embeddings re-ranker flag (BM25 used when blank) |
| `ALLOWED_ORIGINS` | Optional | — | Comma-separated CORS origins (empty = same-origin only) |

\* At least one vision key (`GEMINI_API_KEY` or `OPENAI_API_KEY`) is needed for scanned PDFs and image uploads.

> **Serverless Storage Warning**: Store priority is `KV_REST_API_URL + KV_REST_API_TOKEN` → `REDIS_URL` → in-memory `Map` (local dev only). **Vercel serverless instances do not share memory** — configure Vercel KV or `REDIS_URL` for production.

## API Reference

Full schema and TypeScript contracts are in [docs/CONTRACT.md](docs/CONTRACT.md) and [haqcheck-frontend/lib/contracts.ts](haqcheck-frontend/lib/contracts.ts).

### `GET /api/health`
```bash
curl -s http://localhost:3000/api/health
```

### `POST /api/upload`
```bash
curl -s -F "file=@../test/fixtures/a-multipage-text.pdf;type=application/pdf" \
  http://localhost:3000/api/upload
```

### `POST /api/retrieve`
```bash
curl -s -X POST http://localhost:3000/api/retrieve \
  -H "Content-Type: application/json" \
  -d '{"query":"NEPRA tariff adjustment clause 42","docId":"<DOC_ID>","scope":"both","topK":5}'
```

### `GET /api/documents/:docId`
```bash
curl -s http://localhost:3000/api/documents/<DOC_ID>
```

## Architecture

See [docs/architecture.md](docs/architecture.md) and [docs/architecture.svg](docs/architecture.svg).

- **Extraction**: `unpdf` extracts per-page PDF text; `pdf-lib` isolates scanned pages (`< 40` chars) for vision transcription (concurrency 3, capped at `MAX_VISION_PAGES`).
- **Cleaning & Markers**: Normalizes Unicode, fixes hyphenated line breaks, strips repeated headers/footers (`> 50%` of pages), and emits `[[PAGE N]]` markers.
- **Chunking**: Pure function splitting on paragraph → sentence → word boundaries (~3200 chars, ~400 char overlap) with exact `pageStart`/`pageEnd`.
- **Retrieval**: BM25 with fuzzy/prefix matching, Roman-Urdu synonyms, and title boost across document and KB chunks.

## Project Structure

```text
HaqCheck_AI/
├── docs/
│   ├── CONTRACT.md          # API contract
│   ├── STACK.md             # Detected stack report
│   ├── architecture.md      # Mermaid diagram
│   └── architecture.svg     # Presentation SVG
├── kb/
│   └── _sample.md           # Placeholder KB entry
├── lib/ai/                  # AI prompts, schema & Python RAG prototypes
├── test/fixtures/           # Verification fixtures (a)-(g)
└── haqcheck-frontend/
    ├── app/api/             # Next.js App Router API routes
    ├── lib/                 # Pipeline, chunking, BM25 retrieval, store, contracts
    └── scripts/             # build-kb.ts, generate-fixtures.ts, integration-test.ts
```

## Adding Knowledge Base Content

Drop `.md`, `.txt`, or `.json` files into `/kb/` and run `npm run kb:build` inside `haqcheck-frontend/` (also runs automatically via `prebuild`).

## How to Deploy (Vercel)

1. Import `AtiqaAsif/HaqCheck_AI` into Vercel and set **Root Directory** to `haqcheck-frontend`.
2. Add environment variables (`GEMINI_API_KEY` or `OPENAI_API_KEY`, `KV_REST_API_URL`, `KV_REST_API_TOKEN`, `MAX_UPLOAD_MB=4`) for Production and Preview.
3. Deploy and verify `GET https://<your-app>.vercel.app/api/health`.

## Known Limitations

- Vercel serverless request bodies are capped at ~4.5 MB (`MAX_UPLOAD_MB=4`).
- Scanned PDF pages rely on an external vision API key (`GEMINI_API_KEY` or `OPENAI_API_KEY`); if unset, a warning is returned instead of failing the upload.
- Without `KV_REST_API_URL` / `KV_REST_API_TOKEN`, uploaded documents are stored in-memory only.

## Team Roles

- **Frontend / UI**: Next.js pages (`app/page.tsx`, `dashboard`, `ask`, `complaint`)
- **AI / Prompts / KB**: `lib/ai/` prompts, extraction schema, `/kb/` content
- **Backend / Pipeline / DevOps (Member C)**: `app/api/*`, `lib/*` pipeline, `kb:build`, docs & deployment config
