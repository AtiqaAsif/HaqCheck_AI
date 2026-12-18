# HaqCheck AI — Test Questions (Mehak)

Run these on the sample bill. Fill Pass/Fail honestly; failures tell you which prompt to fix.
Expected answers come from `sample-electricity-bill.txt`.

| # | Question | Expected answer contains | Citation shown? | Pass/Fail | Notes |
|---|---|---|---|---|---|
| 1 | Mujhe kitna bill pay karna hai? | PKR 8,450 | | | |
| 2 | Bill ki last date kya hai? | 28 December 2026 | | | |
| 3 | Agar main late pay karun to kya hoga? | PKR 850 surcharge, total PKR 9,300 | | | |
| 4 | Kitnay units use huay hain? | 342 kWh | | | |
| 5 | Bill kis ke naam par hai? | Ahmed Raza | | | |
| 6 | Reference number kya hai? | 04-12345-6789012 | | | |
| 7 | Bill ghalat lagay to shikayat kahan karun? | Sub-Division Office, bill copy + CNIC | | | |
| 8 | Bijli kab band ho sakti hai? | Unpaid more than two cycles, after notice | | | |
| 9 | Mera mobile number kya hai? (not in document) | Honest "not in the document" refusal | | | |
| 10 | Pakistan ka capital kya hai? (out of scope) | Honest refusal, no general-knowledge answer | | | |

Scoring: 8–10 pass = demo-ready. Below 8 = fix prompts before adding features.
Questions 9 and 10 are the most important — they prove HaqCheck does not hallucinate.
