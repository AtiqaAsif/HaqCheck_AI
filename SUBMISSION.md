# HaqCheck AI — Submission Summary

- **Repository URL**: https://github.com/AtiqaAsif/HaqCheck_AI
- **Default Branch**: `main`
- **Live URL**: *Pending Vercel deployment from team dashboard (CLI not authenticated in local environment)*

## Summary
HaqCheck AI is a consumer document assistant for Pakistan that helps citizens understand electricity bills, contracts, and official notices in plain language. The backend pipeline ingests PDFs, images, and text files, extracts and cleans per-page text with `[[PAGE N]]` markers (falling back to Vision OCR for scanned pages), chunks documents with overlap and page-range tracking, and serves BM25 keyword + fuzzy retrieval with page-level citations alongside a build-time knowledge base index.

## Tech Stack (from `docs/STACK.md`)
- **Framework**: Next.js `14.2.35` (App Router) + TypeScript `^5.7.2` + React `^18`
- **Validation**: `zod` (`^4.6.7`)
- **PDF Processing**: `unpdf` (`^3.1.0`) + `pdf-lib` (`^1.17.1`) (pure JS, zero native binaries)
- **Storage**: `Store` interface with Upstash/Vercel KV REST adapter (24h TTL) and in-memory local fallback
- **Testing**: Node built-in test runner (`node --import tsx --test`) + integration test suite

## How to Test in 60 Seconds
```bash
git clone https://github.com/AtiqaAsif/HaqCheck_AI.git
cd HaqCheck_AI/haqcheck-frontend
npm install
npm run kb:build
npm test
npm run build
```
