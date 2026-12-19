# HaqCheck AI — Backend Architecture

```mermaid
flowchart LR
  B["Browser / Client"] -->|"POST /api/upload"| U["Upload API"]
  U -->|"PDF / Image / Text"| E["Extract & Vision Fallback"]
  E -->|"Raw Pages"| C["Clean & [[PAGE N]] Mark"]
  C -->|"Canonical Text"| CH["Chunker (~800 tok)"]
  CH -->|"Chunks + Meta"| S["Store / Index (24h TTL)"]

  B -->|"POST /api/samples/:id"| SM["Precomputed Samples"]
  SM -->|"Bypasses Live OCR"| S

  KB["/kb/*.md|.txt|.json"] -->|"npm run kb:build"| KBI["lib/kb-index.json"]

  B -->|"POST /api/retrieve"| R["Retrieve API (BM25)"]
  S -->|"Document Chunks"| R
  KBI -->|"KB Chunks"| R
  R -->|"Cited Context"| LLM["Member A LLM (Q&A / Analysis)"]
  LLM -->|"Answer + Citations"| B
```

See [architecture.svg](./architecture.svg) for the presentation-ready vector diagram.
