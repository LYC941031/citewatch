# Runner roadmap

## Shipped in v0.1

- **Perplexity Sonar** (`api:perplexity-sonar`) — `citations[]` +
  `search_results[]`, [n] markers → inline grading.
- **OpenAI Responses web_search** (`api:openai-web_search`) —
  `url_citation` annotations → inline grading; consulted sources
  extend the source list.
- **Manual import** (`manual:*`) — the only supported route for
  consumer surfaces (Doubao app, ChatGPT app, Perplexity web,
  Google AI Overviews, Kimi, Yuanbao...).

## Planned for v0.2

- **DeepSeek** (`api:deepseek-search`) — built-in web search, free
  since 2026-11-18 (token cost only). Blocker: the public docs do
  not fully specify the citation structure of chat responses, so the
  parser must be written and tested against a live response before
  shipping. The runner interface and channel name are already
  reserved; `resolveRunner("deepseek")` fails loudly until then.
- **Qwen / Bailian** (`api:qwen-search`) — `enable_search` /
  Responses `web_search`. The DashScope path can return a source
  list plus numbered markers with the right parameters. Blocker:
  search add-on pricing and marker format need a live check before
  entering the pricing table.

## Candidates for v1.1

- **Claude** (`api:claude-web_search`) — Messages API web_search,
  $10/1k searches + tokens. Structurally similar to the OpenAI
  runner.
- **Grok** (`api:grok-web_search`) — $5/1k web searches + tokens;
  X search adds brand-sentiment value.
- **Doubao Search API** (`api:doubao-search`) — Volcengine Ark.
  Must be labelled as the search-API surface, never as the Doubao
  app; the two retrieval stacks are not documented to be the same.

## Explicitly not planned

- **Gemini grounding** — its additional terms (2026-03-23) restrict
  automated collection/storage of grounded links, which conflicts
  with longitudinal measurement storage. Revisit only if the terms
  change.
- **Any consumer-UI automation** — logged-in scraping of ChatGPT /
  Perplexity / Doubao apps violates those platforms' terms and
  produces unreproducible numbers. Manual import is the route.
- **Google AI Overviews automation** — no official measurement API;
  automated rank checking is treated as machine-generated traffic.
  Manual import only.
