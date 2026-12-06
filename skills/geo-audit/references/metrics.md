# Metric definitions

Every metric is computed **per channel** (platform × surface, e.g.
`api:perplexity-sonar`, `manual:doubao-app`). Denominators are never
merged across channels: an API surface and a consumer app are
different measurements of different systems.

## Denominators

- **Measured questions** — questions with at least one `ok` sample in
  the channel. This is the denominator for citation/inline rates.
- **Unmeasured** — questions whose samples are all `blocked` or
  `error`. They are listed with reasons and excluded from every
  denominator. A fully blocked round has *no* rate (reported as n/a),
  not a 0% rate.
- **Mention denominator** — measured questions with recorded answer
  text. Historical imports without answer text report mention as n/a.

## Rates

- **Citation rate** = questions where the brand domain (or a
  subdomain) appears in the source list of at least one ok sample /
  measured questions. With multiple samples, citewatch also reports
  the **majority rate** (cited in >50% of ok samples) — the gap
  between the two is a stability signal.
- **Inline rate** = questions where at least one brand citation is
  inline (the answer text points at it: an annotation or an [n]
  marker) / measured questions. Inline citations are the ones users
  actually see and click; list-only appearances are weaker.
- **Mention rate** = questions whose answer text contains the brand
  name or an alias / mention denominator. Mentioned ≠ cited: an
  engine can recommend you without linking you, and cite you without
  naming you.

## Position

Position is the brand's rank in the engine's source list (1 = first).
Report the best position per question and per page. A page cited at
position 3/10 is doing different work than one at 20/20.

## Competitor share of voice

Every recorded citation slot counts once. Share = slots for a
domain/brand/competitor ÷ total recorded slots in the channel. Read
it alongside the **"competitor cited, you were not"** question list —
those questions are your content gaps, in priority order.

## Continuity (the trend metric)

LLM answers are stochastic; single-round rates bounce. Continuity
tracks, per cited page and per question:

> cited days ÷ observable days

An **observable day** is a date with at least one `ok` result for that
question (any channel). A fully blocked day (e.g. every platform
behind a login wall) is not observable and never enters the
denominator. A page cited 4/4 observable days is a durable citation;
1/4 is a one-off that may vanish next round. In citewatch's own demo
data, one page held 4/4 across the week, a second held 3/4 and
dropped out in the final round, and a third appeared twice,
source-list only — exactly the distinction continuity exists to make.

## Round comparison

Compare like with like: same channel, same question set. Report rate
delta, gained/lost cited questions, position changes, and new/lost
cited pages. If the question set changed, say so and treat the
comparison as indicative only.

## What not to claim

- Do not convert one round into a trend, or a rate without its
  denominator into a headline.
- Do not claim a fix *caused* a citation change from one before/after
  pair; engines re-rank constantly. Claim association, show
  continuity, and let multiple rounds speak.
- Do not present API-channel numbers as "what ChatGPT users see".
  Name the channel every time.
