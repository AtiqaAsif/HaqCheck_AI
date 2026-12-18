# HaqCheck AI — workflow test report

Provider: Gemini gemini-3.1-flash-lite

## Extraction checks
- PASS has field 'document_type'
- PASS has field 'summary_urdu'
- PASS has field 'parties'
- PASS has field 'amounts'
- PASS has field 'deadlines'
- PASS has field 'obligations_urdu'
- PASS has field 'risk_flags'
- PASS has field 'reference_numbers'
- PASS has field 'key_facts'
- PASS total PKR 8,450 found (sample bill)
- PASS due date 28 December 2026 found (sample bill)
- PASS late surcharge PKR 850 flagged
- PASS summary_urdu is non-empty

## Q&A
- Agar main late pay karun to kya hoga? -> 3 citation(s)
- Bill ghalat lagay to shikayat kahan karun? -> 3 citation(s)
- What is the capital of France? -> 0 citation(s)

## Outputs
- outputs/analysis.json
- outputs/qa.json
- outputs/complaint.txt

Hand these outputs + prompts/ + schema.json + knowledge-base.json to Jasim.