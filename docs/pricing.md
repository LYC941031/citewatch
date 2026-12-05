# Pricing & cost estimation

citewatch itself is free (MIT). API measurement costs whatever the
platforms charge **your** API keys — the tool never sees your keys
beyond the environment variable, and never bills you.

## Built-in price table (verified 2026-12-05)

| Channel | Price basis | 30 questions × 1 sample |
|---|---|---|
| `api:perplexity-sonar` | Sonar $1/M tokens (in+out) + request fee $5–12/1k by search context size (estimate uses mid tier $8/1k; assumes 800 in / 600 out tokens) | ≈ $0.28 |
| `api:openai-web_search` | $10/1k web_search calls + tokens (mini models bill a fixed 8k search-input tokens/call; token prices at gpt-4o-mini rates) | ≈ $0.35 |
| `manual:*` | Your time | $0 |

Estimates are printed before every run and require explicit
confirmation (`--yes` / `confirm_cost: true`). Actual charges come
from the provider; token counts in estimates are assumptions, and
the run receipt records the usage the API actually returned.

## Overriding prices

Providers change prices. Override any figure per project in
`.citewatch/config.json`:

```json
{
  "pricingOverrides": {
    "api:perplexity-sonar": { "perRequestUsd": 0.012 }
  }
}
```

Fields: `perRequestUsd`, `inputPerMillionUsd`,
`outputPerMillionUsd`, `assumedInputTokens`, `assumedOutputTokens`.

## Planned channels (not yet priced)

DeepSeek (built-in search free since 2026-11-18, token cost only)
and Qwen (Bailian search add-on pricing to be verified live) enter
the table when their runners ship in v0.2. Until then their
estimates return "unknown" rather than a made-up number.
