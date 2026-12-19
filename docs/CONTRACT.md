# HaqCheck AI — Backend API Contract (`docs/CONTRACT.md`)

All endpoints live under `/api/*` on the Next.js App Router deployment.
Shared TypeScript types and Zod schemas are exported from `haqcheck-frontend/lib/contracts.ts`.

## Error Envelope (All Endpoints)
Every non-2xx response returns:
```json
{
  "error": {
    "code": "STRING_CODE",
    "message": "Human-readable explanation"
  }
}
```
Common HTTP status codes: `400`, `404`, `413`, `415`, `422`, `429`, `500`. Stack traces and secrets are never returned.

---

## 1. `GET /api/health`
Health check and environment readiness (booleans only, never secret values).

**Response `200 OK`**:
```json
{
  "ok": true,
  "version": "1.0.0",
  "commit": "3e1a5c5",
  "time": "2026-12-19T02:30:00.000Z",
  "env": {
    "llm": true,
    "storage": true
  }
}
```

---

## 2. `POST /api/upload`
Accepts `multipart/form-data` with field `file`.
- **Allowed MIME types**: `application/pdf`, `image/png`, `image/jpeg`, `image/webp`, `text/plain`, `text/markdown`. Others → `415 UNSUPPORTED_MEDIA_TYPE`.
- **Size limit**: `MAX_UPLOAD_MB` (default `4` MB). Exceeding → `413 PAYLOAD_TOO_LARGE`.
- **Corrupt / encrypted PDF**: `422 UNPROCESSABLE_ENTITY`.

**Response `200 OK`**:
```json
{
  "docId": "doc_abc123",
  "filename": "electricity-bill.pdf",
  "mimeType": "application/pdf",
  "pageCount": 2,
  "pages": [
    {
      "page": 1,
      "text": "ISLAMABAD ELECTRIC SUPPLY COMPANY...",
      "source": "text",
      "charCount": 420
    },
    {
      "page": 2,
      "text": "Billing History...",
      "source": "vision",
      "charCount": 185
    }
  ],
  "text": "[[PAGE 1]]\nISLAMABAD ELECTRIC SUPPLY COMPANY...\n[[PAGE 2]]\nBilling History...",
  "chunkCount": 2,
  "warnings": [],
  "truncated": false
}
```

---

## 3. `POST /api/retrieve`
Keyword + fuzzy/prefix BM25 retrieval across the uploaded document, the knowledge base, or both.

**Request Body**:
```json
{
  "query": "late payment surcharge",
  "docId": "doc_abc123",
  "scope": "both",
  "topK": 5
}
```
- `query`: non-empty string (required).
- `docId`: optional string. Required when `scope` is `"document"`, optional for `"both"`. Unknown `docId` → `404 DOC_NOT_FOUND`.
- `scope`: `"document" | "kb" | "both"` (default `"both"`).
- `topK`: integer `1..20` (default `5`).

**Response `200 OK`**:
```json
{
  "results": [
    {
      "chunkId": "kb_electricity-bill-late-surcharge-timeline_0",
      "source": "kb",
      "title": "Timeline for wrong late payment surcharge and due-date extension",
      "pageStart": 1,
      "pageEnd": 1,
      "score": 3.42,
      "text": "A complaint about wrong application of the late payment surcharge (LPS)...",
      "citation": "Timeline for wrong late payment surcharge and due-date extension, p. 1",
      "sourceUrl": "https://nepra.org.pk/",
      "sourceDate": "2026-12-18"
    }
  ],
  "noRelevantResults": false,
  "queryMs": 4
}
```

---

## 4. `GET /api/documents/:docId`
Returns stored document metadata and page-level extracted text for frontend source previews.

**Response `200 OK`**:
```json
{
  "docId": "doc_abc123",
  "filename": "electricity-bill.pdf",
  "mimeType": "application/pdf",
  "pageCount": 2,
  "pages": [
    {
      "page": 1,
      "text": "ISLAMABAD ELECTRIC SUPPLY COMPANY...",
      "source": "text",
      "charCount": 420
    }
  ],
  "text": "[[PAGE 1]]\nISLAMABAD ELECTRIC SUPPLY COMPANY...",
  "chunkCount": 2,
  "warnings": [],
  "truncated": false,
  "createdAt": "2026-12-19T02:30:00.000Z"
}
```
Unknown `docId` → `404 DOC_NOT_FOUND`.
