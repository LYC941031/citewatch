# Designing a question set that measures instead of leading

The question set is the instrument. A biased instrument produces
confident, useless numbers.

## Rules

1. **Ask what users ask.** Questions should sound like a real person
   asking an AI assistant — not like a search query stuffed with
   keywords, and never like an exam about your own site.
2. **No pointers.** No brand domain, no URLs, no "check this site",
   no "according to <brand>". citewatch rejects these automatically;
   treat a rejection as a design bug in the question, not a tool bug.
3. **Verbatim forever.** Once a round is measured, the wording is
   frozen. Changing a question creates a new question id; old rounds
   stay comparable only on unchanged questions.
4. **One question, one intent.** If a question needs two answers,
   split it.

## The four intents

| Intent | What it tests | Example shape |
|---|---|---|
| `brand` | Does the engine know you and describe you correctly? | "What is <brand>? Is it any good? How much does it cost?" |
| `category` | Do you surface when nobody names you? | "What are the best <category> options in 2026?" |
| `comparison` | Do you win head-to-heads? | "<brand> vs <competitor>: which is better for <use case>?" |
| `scenario` | Do you surface in real-life constraints? | "I'm on a tight budget / buying for my parents / a total beginner — what <category> should I pick?" |

Suggested mix for 20–30 questions: brand ~20%, category ~35%,
comparison ~20%, scenario ~25%. Category and scenario questions are
where citations are won or lost; brand questions mostly audit
accuracy.

## Choosing questions that can be cited

Engines cite pages that *compute or conclude* something: a dated
number with its basis, a comparison with a verdict, a procedure with
steps. Pure single-source facts get cited from the original source
(a statistics bureau, a central bank) — you cannot outrank the
primary source on its own fact, and should not waste questions
trying. Prefer questions whose best answer requires combining
sources, reconciling conflicting figures, or applying a rule to a
situation. Those are the questions where a well-built page becomes
the citable one.

For each question, optionally record `expectedPage`: the page you
believe should be cited. The gap between expected and actual cited
pages is your editorial backlog.

## Chinese consumer brands

Doubao (and Kimi/Yuanbao) users ask selection questions in
conversational form ("敏感肌精华推荐", "给妈妈买什么好"). Mirror that
register in scenario questions, and include price/避坑 (pitfall)
phrasings — recommendation-style answers are where Chinese engines
cite most. Measure the Doubao app via manual import; do not confuse
it with any search API surface.
