# Detected Tech Stack (`docs/STACK.md`)

Inspected from the repository on branch `main` before writing any code.

## 1. Language, Framework & Runtime
- **App / API**: TypeScript (`^5.7.2`, `strict: true`) with **Next.js `14.2.35`** (App Router) and **React `^18`** in `haqcheck-frontend/`.
- **Styling**: Tailwind CSS (`^3.4.17`) + PostCSS (`^8.4.49`) + `lucide-react` (`^0.468.0`).
- **Runtime**: Node.js (`v24.15.0` locally; Vercel Serverless Functions in production).
- **AI / RAG Prototypes**: Python `3.14.4` stdlib scripts in `lib/ai/` (`rag_demo.py`, `test_workflow.py`), prompt templates in `lib/ai/prompts/`, and extraction schema in `lib/ai/schema.json`.

## 2. Package Manager & Scripts
- **Package Manager**: `npm` (`11.12.1`) with `haqcheck-frontend/package-lock.json` (`node_modules/` not yet installed).
- **Existing Scripts** (`haqcheck-frontend/package.json`):
  - `dev`: `next dev`
  - `build`: `next build`
  - `start`: `next start`
  - `lint`: `next lint`
- **Missing Scripts** (to be added): `test`, `typecheck`, `kb:build`.

## 3. Existing API Route Conventions
- No `app/api/` routes exist yet.
- Standard Next.js 14 App Router Route Handlers (`haqcheck-frontend/app/api/<endpoint>/route.ts`) using `NextRequest` / `NextResponse`, `zod` for request validation, and JSON error envelope `{ "error": { "code": "STRING", "message": "Human readable" } }`.

## 4. Deployment Configuration
- No `vercel.json` or `.vercel/` directory exists yet.
- Vercel Root Directory should be set to `haqcheck-frontend` (with `haqcheck-frontend/vercel.json` configuring `maxDuration: 60` for `app/api/upload/route.ts`).

## 5. LLM / Vision Provider & SDK
- No LLM SDK is currently in `haqcheck-frontend/package.json`.
- `lib/ai/.env.example` defines:
  - `OPENAI_API_KEY` / `OPENAI_MODEL=gpt-4o-mini`
  - `GEMINI_API_KEY` / `GEMINI_MODEL=gemini-2.5-flash`
- **Decision**: Support both Gemini (`GEMINI_API_KEY` + `GEMINI_MODEL`, default `gemini-2.5-flash`) and OpenAI (`OPENAI_API_KEY` + `OPENAI_MODEL`, default `gpt-4o-mini`) via lightweight `fetch` calls (zero native dependencies, fast cold starts). **Question for team**: Which provider key will be configured in Vercel Production/Preview?

## 6. Storage Layer & Knowledge Base
- No database or vector store is currently configured.
- `lib/ai/knowledge-base.json` exists with 6 NEPRA/PITC electricity billing entries.
- **Decision**:
  - Document store: `Store` interface with Upstash/Vercel KV REST adapter (`KV_REST_API_URL` + `KV_REST_API_TOKEN`), `node-redis` (`redis`, `REDIS_URL`) fallback, and an in-memory `Map` fallback for local dev (24h TTL).
  - Knowledge base: `/kb/*.md|.txt|.json` compiled at build time (`npm run kb:build`) into `haqcheck-frontend/lib/kb-index.json` and cached at module scope.
