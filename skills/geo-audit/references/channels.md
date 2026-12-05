# Channels: what each label means

A **channel** is a platform × surface pair. The label is part of the
measurement: `api:openai-web_search` and `manual:chatgpt-app` measure
different systems and their numbers are never merged.

## API channels (automated, official APIs, your key)

| Channel | Surface | Citation data |
|---|---|---|
| `api:perplexity-sonar` | Perplexity Sonar API | `citations[]` + `search_results[]`; [n] markers in text → inline grading |
| `api:openai-web_search` | OpenAI Responses API `web_search` | `url_citation` annotations (inline by construction) + consulted sources |
| `api:deepseek-search` | DeepSeek built-in search | Planned v0.2 (parser needs a live response) |
| `api:qwen-search` | Qwen (Bailian/DashScope) search | Planned v0.2 |

API surfaces are controllable and reproducible — model and search
behavior are set by the caller. They are the right baseline for
tracking change over time. They are **not** identical to consumer
apps, which add routing, memory, shopping cards and query fan-out.

## Manual channels (consumer surfaces, human-collected)

Consumer apps have no official citation-measurement API, and their
terms prohibit automated extraction of answers. citewatch therefore
never automates them. The user asks each question in the app
themselves and pastes the result; the tool structures and scores it.

Labels: `manual:doubao-app`, `manual:chatgpt-app`,
`manual:perplexity-web`, `manual:google-ai-overviews`, etc.

### Paste format (per question)

```
Question: <question id or exact text>
Answer: <paste the full answer text>
Sources:
1. <url> — <title>
2. <url> — <title>
Inline: <which source numbers appear as markers in the answer, e.g. 1, 3>
```

If a question is blocked (login wall, captcha, rate limit), record it
as blocked with the reason — do not skip it silently and do not retry
around the block. Blocked questions are excluded from denominators
and disclosed in the report; that disclosure is what makes the rest
of the numbers trustworthy.

### Channel honesty rules

- `api:doubao-search` (Volcengine Ark search API, when it lands) is
  **not** the Doubao app. Never label API data with an app name.
- If a platform changes its surface mid-series (e.g. you switch from
  anonymous to logged-in), note it in the round note; comparability
  is affected.
- Historical imports from observation logs may lack full source
  lists. Record position + total when known, mark the rest as not
  recorded. Never reconstruct sources you did not observe.
