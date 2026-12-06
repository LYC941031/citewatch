# citewatch

**Watch who AI answers cite.** citewatch measures whether AI answer
engines — Perplexity, ChatGPT/OpenAI, Doubao, and more — cite your
brand or website, how often, in what position, and against which
competitors. It ships as an MCP server, a Claude Code skill, and a
CLI, all running locally on your own API keys.

[中文说明](README.zh-CN.md)

## Why another GEO tool?

Most tools score your site's *readiness* or scrape consumer apps
through grey-area services. citewatch measures **actual citation
outcomes over time**, with a methodology extracted from five rounds
of real retests against production engines:

- **Per-channel denominators, never merged.** `api:perplexity-sonar`
  and `manual:doubao-app` are different systems; their rates are
  reported separately, always with denominators (`2/9`, not just
  `22%`).
- **Unmeasured ≠ zero.** A question blocked by a login wall, captcha
  or rate limit is excluded from the denominator and disclosed —
  never scored as 0%. A fully blocked round is *unobservable*.
- **Inline vs source-list grading**, with source-list positions.
- **Continuity**: cited days ÷ observable days per page. One round
  is a sample; continuity is the trend.
- **Competitor share of voice** plus the "competitor cited, you
  weren't" question list — your content gaps, in order.
- **Official APIs + manual import only.** No consumer-UI automation,
  no login-wall bypassing, no scraping. Consumer surfaces (Doubao
  app, ChatGPT app) are measured by importing answers you collected
  yourself.

## See it on real data

[`examples/aiunlockhub/`](examples/aiunlockhub/) contains five real
retest rounds (2026-11-30 → 2026-12-06, a full 7-day test) measuring
a live content site across Perplexity, ChatGPT and Doubao — including
the round where every platform was behind a login wall. The generated
report reproduces the hand-kept log exactly:

- Observable days: **4** (the fully blocked 2026-12-01 round is
  excluded, not zeroed)
- Perplexity total: **9/39 = 23.1%** cited (ChatGPT 0/40, Doubao
  0/39 — every citation came from Perplexity)
- Page 035 (gold futures V-reversal): cited **4/4** observable days,
  inline every time after round 1
- Page 022 (childcare subsidy guide): cited **3/4**, position
  improving 5 → 5 → 3 and upgrading from list-only to inline —
  then dropping out in the final round
- Page 013 (A-share rally): cited **2/4** — source-list only both
  times (20/20, then 10/11), never inline

Run it yourself: `npm run demo`.

## Quick start

Requires Node ≥ 20.

```bash
export PERPLEXITY_API_KEY=...   # and/or OPENAI_API_KEY
npx citewatch init --brand "Acme" --domains acme.com --competitors "Rival:rival.io"
npx citewatch questions --template --category "widgets"
npx citewatch estimate --platforms perplexity,openai
npx citewatch run --platforms perplexity,openai --yes
npx citewatch report --site-check
```

Reports land in `.citewatch/reports/` as Markdown and single-file
HTML. All state is JSON in `.citewatch/` — git-friendly, diffable,
yours. Raw API responses are archived per round so detection can be
replayed later.

Measure a consumer surface (e.g. the Doubao app) by asking the
questions yourself and importing:

```bash
npx citewatch import --label doubao-app --file entries.json
```

## MCP server

```json
{
  "mcpServers": {
    "citewatch": { "command": "npx", "args": ["-y", "citewatch", "mcp"] }
  }
}
```

11 tools: `geo_init_project`, `geo_set_questions`,
`geo_estimate_cost`, `geo_run_audit` (requires cost confirmation),
`geo_import_manual`, `geo_get_metrics`, `geo_compare_rounds`,
`geo_check_site`, `geo_suggest_fixes`, `geo_generate_report`,
`geo_list_rounds`.

## Claude Code skill

The `geo-audit` skill ([`skills/geo-audit/`](skills/geo-audit/))
walks an agent through the full loop: question design → cost
estimate → audit → interpretation → fixes → re-test scheduling,
with the methodology discipline built in. Install via the plugin
manifest (`.claude-plugin/plugin.json`) or copy the folder into
`.claude/skills/`. The skill format is the cross-tool Agent Skills
standard, so it also works in Codex, Cursor and other compatible
agents.

## What it measures / what it doesn't

**Measures:** citation rate, inline citation rate, mention rate,
competitor share of voice, source-list positions, cited pages,
multi-round continuity — per channel, with denominators, from
official APIs and human-collected consumer data.

**Doesn't:** guarantee citations, automate consumer apps, bypass
login walls or captchas, scrape Google AI Overviews, or collapse
everything into a single "AI score". API surfaces are not consumer
surfaces, and every report says so. See
[docs/methodology.md](docs/methodology.md).

## Cost

citewatch is free. API runs cost your provider's prices (≈ $0.28
per 30-question Perplexity round at the 2026-12-05 verified table);
every run prints an estimate first and requires confirmation. See
[docs/pricing.md](docs/pricing.md).

## Roadmap

- v0.2: DeepSeek and Qwen runners (interfaces reserved; parsers
  pending live-response verification)
- v1.1: Claude and Grok runners; Doubao Search API channel
  (labelled as the API surface, never the app)
- Not planned: Gemini grounding (terms restrict link storage),
  any consumer-UI automation

See [docs/runners-roadmap.md](docs/runners-roadmap.md).

## Development

```bash
npm install
npm run demo   # builds the demo project + report, verifies acceptance numbers
npm test       # 32 tests: detection, denominators, continuity, runners, reports
```

## License

MIT
