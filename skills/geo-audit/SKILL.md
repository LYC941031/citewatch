---
name: geo-audit
description: Measure whether AI answer engines (Perplexity, ChatGPT/OpenAI, Doubao, DeepSeek, Qwen) cite a brand or website, compute citation/mention rates and competitor share with strict per-channel denominators, track multi-round continuity, and produce site fixes (llms.txt, FAQ JSON-LD, robots). Use when the user asks to check AI visibility, GEO/AEO citation, whether ChatGPT/Perplexity/Doubao mentions or cites their brand/site, to compare citation rounds, or to improve AI citability. Requires the citewatch MCP server (tools geo_*); if unavailable, use the citewatch CLI via npx.
license: MIT
---

# GEO Audit (citewatch)

You are running an AI-citation measurement. The value of the result is
entirely in its methodology — a sloppy number is worse than no number.
Follow the discipline below exactly; it comes from 5 rounds of real
retests against production engines.

## Non-negotiable methodology

1. **Verbatim questions, fresh conversations.** Ask each question exactly
   as written, one fresh conversation per question. Never paste the
   brand's URL into a question, never hint "go check this site". The
   tool rejects polluted questions — do not work around the rejection;
   rewrite the question instead.
2. **Per-channel denominators, never merged.** API surfaces
   (`api:perplexity-sonar`, `api:openai-web_search`) are not consumer
   surfaces (`manual:doubao-app`, `manual:chatgpt-app`). Report every
   rate with its channel and its denominator (e.g. `2/9`, not just
   `22%`). Never average channels together.
3. **Unmeasured is not zero.** If a question is blocked (login wall,
   captcha, rate limit) or errors, it is excluded from the denominator
   and listed as unmeasured. Never bypass a login wall, captcha or
   rate limit, and never automate a consumer app UI — consumer
   surfaces are measured only by manual import of answers the user
   collected themselves.
4. **Inline ≠ listed.** An inline citation (the answer text points at
   the source) is stronger than a source-list-only appearance. Report
   both, plus the source-list position.
5. **Mention ≠ citation.** Brand name in the answer text is a mention;
   a source link is a citation. Report separately.
6. **One round is a sample.** LLM answers are stochastic. Judge trends
   by continuity over observable days (cited days / observable days)
   across rounds, and say so. Never promise that any fix "will get you
   cited".

## Workflow: full audit

1. **Collect brand facts.** Brand name, aliases, primary domain (+
   subdomains), main competitors with domains, locale. If the user
   only gives a website, fetch its homepage title/about to propose
   aliases and competitors, then confirm with the user.
2. **Initialize.** Call `geo_init_project`. If a project already
   exists, load it instead (`geo_list_rounds` to see history).
3. **Question set.** Call `geo_set_questions` with a template for the
   category, then review the generated questions with the user:
   rewrite template variants into real user questions, keep the
   brand/category/comparison/scenario mix, remove anything polluted.
   20–30 questions is a good size. For Chinese consumer brands, make
   sure scenario questions reflect how users actually ask Doubao
   (selection/recommendation phrasing). See
   [references/question-design.md](references/question-design.md).
4. **Estimate before spending.** Call `geo_estimate_cost` and show the
   user the number. Only after they confirm, call `geo_run_audit`
   with `confirm_cost: true`. API keys come from the environment
   (`PERPLEXITY_API_KEY`, `OPENAI_API_KEY`) — never ask the user to
   paste a key into chat; tell them to export it in their shell.
5. **Consumer surfaces (optional).** If the user wants Doubao app /
   ChatGPT app numbers, give them the per-question checklist and the
   paste format from
   [references/channels.md](references/channels.md), collect their
   pasted answers + source lists, and call `geo_import_manual` with
   the right label (e.g. `doubao-app`). Explain that manual channels
   are reported separately from API channels.
6. **Report.** Call `geo_generate_report` (format `both`,
   `include_site_check: true` when the brand has a website).
7. **Interpret.** Lead with denominators and channels, then rates.
   Call out: cited pages and their positions, inline vs list-only,
   "competitor cited, you were not" questions (these are the
   highest-value content gaps), and unmeasured questions with
   reasons. Use the definitions in
   [references/metrics.md](references/metrics.md). Do not inflate a
   single round into a trend.
8. **Fixes.** Call `geo_check_site` / `geo_suggest_fixes`. Walk the
   user through each draft file (llms.txt, FAQ JSON-LD, robots
   snippet): what it does, what they must fill in (FAQ answers are
   TODOs — help them draft answers that lead with a dated conclusion
   number, then evidence). Never edit the user's site files without
   explicit approval.
9. **Agree the re-test.** Propose a re-run date 3–7 days after fixes
   ship, same question set. On the return visit: run a new round,
   call `geo_compare_rounds`, and report continuity (cited days /
   observable days) with the honest caveat that correlation with the
   fix is not proof of causation.

## Quick paths

- "Just check my site readiness" → `geo_check_site` +
  `geo_suggest_fixes`, skip measurement.
- "Compare with last time" → `geo_list_rounds`, pick rounds,
  `geo_compare_rounds`.
- "What do these numbers mean?" → `geo_get_metrics`, interpret per
  references/metrics.md.

## If the MCP tools are unavailable

Use the CLI (same engine, same files):

```bash
npx citewatch init --brand "Acme" --domains acme.com --competitors "Rival:rival.io"
npx citewatch questions --template --category "widgets"
npx citewatch estimate --platforms perplexity,openai
npx citewatch run --platforms perplexity,openai --yes
npx citewatch report --site-check
```

## References

- [references/metrics.md](references/metrics.md) — metric definitions
  and how to read them without fooling yourself.
- [references/channels.md](references/channels.md) — channel labels,
  API vs consumer surfaces, manual-import paste format.
- [references/question-design.md](references/question-design.md) —
  designing a question set that measures instead of leading.
- [references/report-methodology.md](references/report-methodology.md)
  — the methodology statement to attach to client-facing reports.
