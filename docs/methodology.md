# Methodology

citewatch's methodology was not designed on a whiteboard. It was
extracted from five rounds of real citation retests run against
Perplexity, ChatGPT and Doubao in November–December 2026, measuring
whether a real content site (AI Unlock Hub) gets cited by AI answers.
Every rule below exists because a round of testing proved it
necessary. The full demo dataset ships in
[`examples/aiunlockhub/`](../examples/aiunlockhub/).

## The rules

1. **Same questions, verbatim, fresh conversations.** Each question
   is asked exactly as written, in a new conversation, with no links
   and no hints ("go check this site" invalidates the measurement).
   The question set is frozen once measured; edits create new ids.
2. **Per-channel denominators.** A channel is a platform × surface
   pair (`api:perplexity-sonar`, `manual:doubao-app`). API surfaces
   and consumer apps are different systems; their denominators are
   never merged and their rates never averaged.
3. **Unmeasured ≠ zero.** In round 2 of the demo data, all three
   platforms were behind login walls: 30 questions asked, 0 source
   lists readable. Scoring that as "0% citation" would have been a
   lie. Blocked/failed measurements are excluded from denominators
   and disclosed with reasons. A fully blocked day is *unobservable*
   and disappears from continuity denominators entirely.
4. **Inline vs source-list grading.** Round 1 citations appeared only
   in Perplexity's source list; by round 3 the same pages earned
   inline markers in the answer text. Those are different strengths
   of citation and are counted separately, with source-list position
   recorded (a citation at 20/20 is not one at 3/10).
5. **Mention ≠ citation.** Engines often answer correctly from
   primary sources without citing you, and sometimes cite you
   without naming you. Both signals are reported, separately.
6. **Continuity over snapshots.** Cited days ÷ observable days, per
   page. In the demo: one page held 4/4 observable days across the
   week; a second held 3/4 and dropped out in the final round; a
   third appeared twice, source-list only (20/20, then 10/11). A
   single-round snapshot cannot tell those apart; continuity can.
7. **Raw responses are archived.** Every round stores the raw API
   payloads next to the parsed results, so detection rules can be
   replayed and improved without re-spending API budget.

## What citewatch does not do

- It does not automate consumer app UIs, bypass login walls or
  captchas, or scrape answers. Consumer surfaces are measured by
  manual import only.
- It does not promise citations. It measures visibility and produces
  legitimate fixes (llms.txt, structured data, citable content
  structure). Anyone selling "guaranteed AI citations" is selling
  something else.
- It does not synthesize a single "AI score". Counts and rates with
  denominators, or nothing.

## Question design

See [skills/geo-audit/references/question-design.md](../skills/geo-audit/references/question-design.md).
Short version: ask what users ask, across brand/category/comparison/
scenario intents, and prefer questions whose best answer requires
computation or reconciliation — primary-source facts get cited from
the primary source, and no amount of optimization changes that.
