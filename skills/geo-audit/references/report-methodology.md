# Methodology statement (attach to client-facing reports)

**What was measured.** For a fixed set of questions, asked verbatim
in fresh conversations with no links or hints, we recorded whether
each AI engine's answer cited the brand's domain, whether the
citation was inline in the answer text or only in the source list,
the citation's position in the source list, whether the brand was
mentioned by name, and which competitor domains were cited instead.

**Channels.** Measurements are reported per channel (platform ×
surface). API channels (`api:perplexity-sonar`,
`api:openai-web_search`) use official APIs and measure the API
surface, which is reproducible but not identical to consumer apps.
Consumer surfaces (e.g. `manual:doubao-app`, `manual:chatgpt-app`)
are collected by a human asking the questions in the app and
importing the answers; no consumer UI is automated, and no login
wall, captcha or rate limit is bypassed. Channel denominators are
never merged.

**Denominators.** Every rate is reported with its denominator:
measured questions in that channel. Questions that could not be
measured (blocked or failed) are listed separately with reasons and
excluded from denominators — they are never scored as zero. A round
in which nothing could be measured is reported as unobservable, not
as 0%.

**Continuity.** Because LLM answers are stochastic, single-round
rates are samples. Trend claims rest on continuity: for each cited
page, cited days ÷ observable days across rounds, where an
observable day is a date with at least one successful measurement.

**Limits.** Citation is not ranking, traffic, or revenue. Engines
change models and retrieval without notice; before/after comparisons
show association, not proof of causation. This report measures
visibility; it does not guarantee that any optimization will produce
citations.

*Generated with citewatch (open source, MIT). Raw responses are
archived with each round and can be re-scored when detection rules
improve.*
