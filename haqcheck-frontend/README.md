# HaqCheck AI — Frontend starter

A Next.js 14 + React + TypeScript + Tailwind CSS frontend starter for the HaqCheck AI hackathon MVP.

## Run locally

1. Install Node.js (LTS).
2. Open this folder in VS Code.
3. In the terminal run:

```bash
npm install
npm run dev
```

4. Open http://localhost:3000

## Pages

- `/` — landing page and PDF/JPG/PNG upload UI
- `/dashboard` — document analysis dashboard
- `/ask` — question-and-answer chat UI
- `/complaint` — editable complaint draft and checklist

## Important integration notes

This is a frontend starter. The dashboard uses demo data from `lib/mock-data.ts`; the chat returns a clearly labelled placeholder response. The selected file name is saved in `sessionStorage`, but the file is not uploaded to a server yet.

Before integrating, agree the API request/response contract with the backend teammate. The PRD's extraction schema is the starting point. Replace mock data and placeholder handlers with your team's actual API endpoints. Do not display demo facts as real extracted facts in production.

## Suggested Git workflow

Create a feature branch before making changes:

```bash
git switch -c feature/frontend
```

Commit your work:

```bash
git add .
git commit -m "Build HaqCheck frontend MVP"
git push -u origin feature/frontend
```

Open a pull request so the team can review and merge it.
