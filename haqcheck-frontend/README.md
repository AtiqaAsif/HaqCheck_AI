# HaqCheck AI

A Next.js 14 + React + TypeScript + Tailwind CSS app for uploading documents, extracting their text, and asking source-grounded questions.

## Run locally

1. Install Node.js (LTS).
2. Copy `.env.example` to `.env.local` and set `GEMINI_API_KEY` or `OPENAI_API_KEY`. Image OCR and chat require a valid provider key.
3. Install dependencies and run the app:

```bash
npm install
npm run dev
```

4. Open http://localhost:3000. Check `/api/health`; `env.llm` should be `true`.

## Pages

- `/` — landing page and PDF/JPG/PNG upload UI
- `/dashboard` — extracted text from the uploaded document
- `/ask` — question-and-answer chat UI
- `/complaint` — editable draft based on the user's document and issue description

Image uploads fail with an actionable error if OCR is not configured or cannot extract text; empty results are never saved as successful uploads. Documents are stored in memory locally unless Redis or KV is configured.
