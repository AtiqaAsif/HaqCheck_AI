#!/usr/bin/env python3
"""
HaqCheck AI — minimal RAG demo (Mehak's Step 2 + 3)
Pure Python standard library. No installs needed.

What it shows:
  1. CHUNKING   : split a document into small pieces, each tagged with source + page
  2. RETRIEVAL  : score chunks against the question (TF-IDF), return top 3
  3. NOT-FOUND  : if nothing matches well enough, refuse instead of guessing
  4. PROMPT     : build the grounded Q&A prompt to paste into an LLM

Run:
  python3 rag_demo.py "What happens if I pay late?"
  python3 rag_demo.py "Agar main late pay karun to kya hoga?"
  python3 rag_demo.py "What is the capital of France?"
"""

import json
import math
import re
import sys
from collections import Counter
from pathlib import Path

HERE = Path(__file__).parent
TOP_K = 3
MIN_SCORE = 0.08  # below this, we say "not found" instead of guessing

STOPWORDS = {
    "the", "a", "an", "is", "are", "what", "how", "when", "where", "who",
    "i", "me", "my", "to", "of", "in", "on", "for", "and", "or", "if",
    "kya", "hai", "hain", "mera", "meri", "mujhe", "karun", "karna",
    "agar", "main", "toh", "ka", "ki", "ke", "se", "par", "bhi",
}

# Roman-Urdu question words -> English document words.
# This tiny dictionary is why Roman Urdu questions can search an English bill.
SYNONYMS = {
    "kitna": ["total", "payable", "amount"],
    "kitnay": ["total", "units"],
    "bill": ["bill", "payable"],
    "last": ["due", "date"],
    "date": ["due", "date"],
    "late": ["late", "surcharge", "due"],
    "pay": ["payment", "payable"],
    "units": ["units", "consumed"],
    "naam": ["consumer", "name"],
    "shikayat": ["complaint"],
    "ghalat": ["incorrect", "complaint"],
    "bijli": ["electricity", "supply"],
    "band": ["disconnected"],
    "reference": ["reference", "number"],
    "number": ["number"],
}


def tokenize(text):
    words = re.findall(r"[a-z0-9]+", text.lower())
    return [w for w in words if w not in STOPWORDS and len(w) > 1]


def expand_query(question):
    """Add English synonyms for Roman-Urdu words so retrieval can match."""
    tokens = tokenize(question)
    expanded = list(tokens)
    for token in tokens:
        expanded.extend(SYNONYMS.get(token, []))
    return expanded


def chunk_text(text, source, page=1, max_words=60, overlap=15):
    """Split text into overlapping word windows, keeping source metadata."""
    words = text.split()
    chunks = []
    step = max_words - overlap
    for start in range(0, max(len(words), 1), step):
        piece = " ".join(words[start:start + max_words]).strip()
        if piece:
            chunks.append({"text": piece, "source": source, "page": page})
        if start + max_words >= len(words):
            break
    return chunks


def load_chunks():
    chunks = []
    bill = (HERE / "sample-electricity-bill.txt").read_text(encoding="utf-8")
    chunks += chunk_text(bill, source="Uploaded document (sample bill)", page=1)
    kb_path = HERE / "knowledge-base.json"
    if not kb_path.exists():
        kb_path = HERE / "knowledge-base-sample.json"
    kb = json.loads(kb_path.read_text(encoding="utf-8"))
    for entry in kb:
        for chunk in chunk_text(entry["text"], source=entry["title"]):
            chunk["url"] = entry["source_url"]
            chunks.append(chunk)
    return chunks


def retrieve(question, chunks):
    """TF-IDF cosine similarity between the question and every chunk."""
    query_tokens = expand_query(question)
    if not query_tokens:
        return []
    chunk_tokens = [tokenize(c["text"]) for c in chunks]
    n = len(chunks)
    df = Counter()
    for tokens in chunk_tokens:
        df.update(set(tokens))

    def vector(tokens):
        counts = Counter(tokens)
        vec = {}
        for token, count in counts.items():
            idf = math.log((n + 1) / (df.get(token, 0) + 1)) + 1
            vec[token] = count * idf
        norm = math.sqrt(sum(v * v for v in vec.values())) or 1
        return {t: v / norm for t, v in vec.items()}

    query_vec = vector(query_tokens)
    scored = []
    for chunk, tokens in zip(chunks, chunk_tokens):
        chunk_vec = vector(tokens)
        score = sum(query_vec.get(t, 0) * chunk_vec.get(t, 0) for t in query_vec)
        scored.append((score, chunk))
    scored.sort(key=lambda item: item[0], reverse=True)
    return [(s, c) for s, c in scored[:TOP_K] if s >= MIN_SCORE]


def build_prompt(question, results):
    sources = []
    for score, chunk in results:
        label = f"[Source: {chunk['source']}, page {chunk.get('page', 1)}"
        if chunk.get("url"):
            label += f", {chunk['url']}"
        label += "]"
        sources.append(f"{label}\n{chunk['text']}")
    return (
        "You are HaqCheck AI. Answer the user's question using ONLY the sources below.\n"
        "Answer in simple, everyday Urdu (Urdu script), 2-5 short sentences.\n"
        "Add citations like [Source: name, page X]. Never invent amounts, dates or procedures.\n"
        "If the sources do not contain the answer, say it is not in the document.\n\n"
        "SOURCES:\n" + "\n\n".join(sources) +
        f"\n\nUSER QUESTION:\n{question}"
    )


def main():
    question = " ".join(sys.argv[1:]) or "What happens if I pay late?"
    chunks = load_chunks()
    print(f"Question: {question}")
    print(f"Chunks searched: {len(chunks)}\n")
    results = retrieve(question, chunks)
    if not results:
        print("NOT FOUND: no chunk matched well enough.")
        print("HaqCheck must refuse here instead of guessing:")
        print('  "Yeh maloomat aap ki dastaveez ya hamaray verified sources mein nahi hai."')
        return
    for score, chunk in results:
        print(f"--- score {score:.3f} | {chunk['source']} (page {chunk.get('page', 1)})")
        print(chunk["text"][:300] + "\n")
    print("=" * 60)
    print("PROMPT TO SEND TO THE LLM (Step 3 — paste and test):")
    print("=" * 60)
    print(build_prompt(question, results))


if __name__ == "__main__":
    main()
