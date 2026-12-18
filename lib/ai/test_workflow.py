#!/usr/bin/env python3
"""
HaqCheck AI — Mehak's complete workflow test with a real LLM API.

Simulates exactly what Jasim will hand you in the real app:
extracted document TEXT (from his PDF/OCR step), then runs your full AI side:
  1. Extraction prompt  -> structured JSON (validated)
  2. Chunk + retrieve   -> relevant chunks from document + knowledge base
  3. Grounded Q&A       -> Urdu answer with citations (+ one refusal test)
  4. Complaint prompt   -> editable draft + checklist
Outputs are saved to outputs/ — those files are part of your handover to Jasim.

Setup (pick ONE provider; never commit your key):
  Copy .env.example to .env and fill in your key, OR set environment variables:
    OpenAI:  OPENAI_API_KEY=...            (optional OPENAI_MODEL, default gpt-4o-mini)
    Gemini:  GEMINI_API_KEY=...            (optional GEMINI_MODEL, default gemini-2.5-flash)

Run:
  python3 test_workflow.py                 # real API call using your key
  python3 test_workflow.py --mock          # no key needed, tests pipeline with mock data
  python3 test_workflow.py my-document.txt # test on other extracted text (e.g. a contract)
"""

import json
import os
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path

HERE = Path(__file__).parent
sys.path.insert(0, str(HERE))
from HaqCheck_AI.lib.ai.rag_demo import chunk_text, retrieve  # noqa: E402

OUT = HERE / "outputs"


def load_env():
    env_file = HERE / ".env"
    if env_file.exists():
        for line in env_file.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                key, value = line.split("=", 1)
                os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


def load_prompt(name):
    text = (HERE / "prompts" / name).read_text(encoding="utf-8")
    return text.split("---", 1)[1].strip() if "---" in text else text


def call_llm(prompt, json_mode=False):
    """One function Jasim will replace with his lib/llm.ts. Same prompts."""
    if os.environ.get("OPENAI_API_KEY"):
        model = os.environ.get("OPENAI_MODEL", "gpt-4o-mini")
        payload = {
            "model": model,
            "temperature": 0.1,
            "messages": [{"role": "user", "content": prompt}],
        }
        if json_mode:
            payload["response_format"] = {"type": "json_object"}
        req = urllib.request.Request(
            "https://api.openai.com/v1/chat/completions",
            data=json.dumps(payload).encode(),
            headers={
                "Content-Type": "application/json",
                "Authorization": f"Bearer {os.environ['OPENAI_API_KEY']}",
            },
        )
        with urllib.request.urlopen(req, timeout=90) as resp:
            data = json.loads(resp.read())
        return data["choices"][0]["message"]["content"], f"OpenAI {model}"

    if os.environ.get("GEMINI_API_KEY"):
        model = os.environ.get("GEMINI_MODEL", "gemini-2.5-flash")
        payload = {
            "contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": {"temperature": 0.1},
        }
        if json_mode:
            payload["generationConfig"]["responseMimeType"] = "application/json"
        req = urllib.request.Request(
            f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent",
            data=json.dumps(payload).encode(),
            headers={
                "Content-Type": "application/json",
                "x-goog-api-key": os.environ["GEMINI_API_KEY"],
            },
        )
        with urllib.request.urlopen(req, timeout=90) as resp:
            data = json.loads(resp.read())
        return data["candidates"][0]["content"]["parts"][0]["text"], f"Gemini {model}"

    raise SystemExit(
        "No API key found. Copy .env.example to .env and add OPENAI_API_KEY or "
        "GEMINI_API_KEY, or run with --mock to test without a key."
    )


def parse_json(text):
    cleaned = re.sub(r"^```(?:json)?|```$", "", text.strip(), flags=re.MULTILINE).strip()
    return json.loads(cleaned)


def validate_analysis(analysis):
    required = ["document_type", "summary_urdu", "parties", "amounts", "deadlines",
                "obligations_urdu", "risk_flags", "reference_numbers", "key_facts"]
    checks = []
    for key in required:
        checks.append((f"has field '{key}'", key in analysis))
    blob = json.dumps(analysis, ensure_ascii=False)
    checks.append(("total PKR 8,450 found (sample bill)", "8,450" in blob))
    checks.append(("due date 28 December 2026 found (sample bill)", "28 December 2026" in blob))
    checks.append(("late surcharge PKR 850 flagged", "850" in blob and len(analysis.get("risk_flags", [])) > 0))
    checks.append(("summary_urdu is non-empty", bool(analysis.get("summary_urdu", "").strip())))
    return checks


def main():
    load_env()
    mock = "--mock" in sys.argv
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    doc_path = Path(args[0]) if args else HERE / "sample-electricity-bill.txt"
    document_text = doc_path.read_text(encoding="utf-8")
    OUT.mkdir(exist_ok=True)
    report = ["# HaqCheck AI — workflow test report", ""]
    provider = "MOCK (no API call)"

    # ---- Step 1: extraction -------------------------------------------------
    print("Step 1/4  Extraction prompt -> JSON ...")
    if mock:
        analysis = json.loads((HERE / "mock-analysis.json").read_text(encoding="utf-8"))
    else:
        prompt = load_prompt("extraction-prompt.md").replace(
            "<<<PASTE DOCUMENT TEXT HERE>>>", document_text)
        raw, provider = call_llm(prompt, json_mode=True)
        analysis = parse_json(raw)
    (OUT / "analysis.json").write_text(
        json.dumps(analysis, ensure_ascii=False, indent=2), encoding="utf-8")
    checks = validate_analysis(analysis)
    for name, ok in checks:
        print(f"          {'PASS' if ok else 'FAIL'}  {name}")
    report += [f"Provider: {provider}", "", "## Extraction checks"] + \
              [f"- {'PASS' if ok else 'FAIL'} {name}" for name, ok in checks] + [""]

    # ---- Step 2 + 3: retrieval and grounded Q&A -----------------------------
    print("Step 2/4  Chunking document + knowledge base ...")
    chunks = chunk_text(document_text, source="Uploaded document", page=1)
    kb_path = HERE / "knowledge-base.json"
    if not kb_path.exists():
        kb_path = HERE / "knowledge-base-sample.json"
    for entry in json.loads(kb_path.read_text(encoding="utf-8")):
        for chunk in chunk_text(entry["text"], source=entry["title"]):
            chunk["url"] = entry["source_url"]
            chunks.append(chunk)
    print(f"          {len(chunks)} chunks ready")

    print("Step 3/4  Grounded Q&A (2 answerable + 1 refusal test) ...")
    questions = [
        "Agar main late pay karun to kya hoga?",
        "Bill ghalat lagay to shikayat kahan karun?",
        "What is the capital of France?",
    ]
    qa_results = []
    for question in questions:
        results = retrieve(question, chunks)
        if not results:
            answer = "Yeh maloomat aap ki dastaveez ya hamaray verified sources mein nahi hai."
            citations = []
            print(f"          REFUSED (correct if out of scope): {question}")
        else:
            sources = "\n\n".join(
                f"[Source: {c['source']}, page {c.get('page', 1)}"
                + (f", {c['url']}" if c.get("url") else "") + f"]\n{c['text']}"
                for _, c in results)
            prompt = (load_prompt("qa-prompt.md")
                      .replace("<<<RETRIEVED CHUNKS HERE, each labelled with source name and page/url>>>", sources)
                      .replace("<<<QUESTION HERE>>>", question))
            if mock:
                answer = "[MOCK ANSWER] " + results[0][1]["text"][:200]
            else:
                answer, provider = call_llm(prompt)
            citations = [{"source": c["source"], "page": c.get("page", 1),
                          "url": c.get("url")} for _, c in results]
            print(f"          ANSWERED: {question}  ({len(citations)} citations)")
        qa_results.append({"question": question, "answer": answer, "citations": citations})
    (OUT / "qa.json").write_text(
        json.dumps(qa_results, ensure_ascii=False, indent=2), encoding="utf-8")
    report += ["## Q&A"] + [f"- {r['question']} -> {len(r['citations'])} citation(s)"
                             for r in qa_results] + [""]

    # ---- Step 4: complaint draft --------------------------------------------
    print("Step 4/4  Complaint draft ...")
    procedure = retrieve("How do I complain about a wrong bill?", chunks)
    procedure_text = "\n\n".join(
        f"[Source: {c['source']}" + (f", {c['url']}" if c.get("url") else "") + f"]\n{c['text']}"
        for _, c in procedure) or "No procedure found in knowledge base."
    prompt = (load_prompt("complaint-prompt.md")
              .replace("<<<STEP 1 JSON OUTPUT HERE>>>",
                       json.dumps(analysis, ensure_ascii=False, indent=2))
              .replace('<<<E.G. "Bill zyada aya hai, units ghalat lag rahay hain">>>',
                       "Bill zyada aya hai, units ghalat lag rahay hain")
              .replace("<<<RETRIEVED PROCEDURE CHUNK + SOURCE NAME + URL HERE>>>", procedure_text))
    if mock:
        draft = "[MOCK DRAFT] Real draft is generated when you run without --mock."
    else:
        draft, provider = call_llm(prompt)
    (OUT / "complaint.txt").write_text(draft, encoding="utf-8")
    print("          saved outputs/complaint.txt")

    report += ["## Outputs", "- outputs/analysis.json", "- outputs/qa.json",
               "- outputs/complaint.txt", "",
               "Hand these outputs + prompts/ + schema.json + knowledge-base.json to Jasim."]
    (OUT / "test-report.md").write_text("\n".join(report), encoding="utf-8")
    passed = sum(1 for _, ok in checks if ok)
    print(f"\nDone ({provider}). Extraction checks: {passed}/{len(checks)} passed.")
    print("Outputs in outputs/ — analysis.json, qa.json, complaint.txt, test-report.md")


if __name__ == "__main__":
    try:
        main()
    except urllib.error.HTTPError as e:
        body = e.read().decode(errors="ignore")[:400]
        raise SystemExit(f"API error {e.code}: {body}\nCheck your key, model name and quota.")
    except json.JSONDecodeError as e:
        raise SystemExit(f"LLM did not return valid JSON: {e}\nTighten the extraction prompt and re-run.")
