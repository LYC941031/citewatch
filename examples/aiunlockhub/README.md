# Demo: AI Unlock Hub, 5 real retest rounds (7-day test)

This example replays five rounds of real citation measurement
(2026-11-30 → 2026-12-06) against a live content site,
[AI Unlock Hub](https://aiunlockhub.com), across Perplexity,
ChatGPT and Doubao. The same 10 questions were asked verbatim in
fresh conversations each round; every source list was checked by
hand. It is the dataset citewatch's methodology was extracted from.

## Rebuild it

```bash
npm run demo
```

This wipes and rebuilds `project/.citewatch/` from `data/`, imports
all 15 channel-rounds through the manual-import path, regenerates
the report, and asserts the acceptance numbers. It exits non-zero
if the tool's output ever diverges from the hand-kept log.

## What's here

- `data/project.json` — brand config + the 10 questions (each with
  its expected page) + a provenance note.
- `data/rounds.json` — 15 channel-rounds in manual-import format.
- `build-demo.mjs` — the rebuild + verification script.
- `project/` — the built citewatch project (committed so tests pass
  on a fresh clone).
- `report-2026-12-06.md` / `.html` — the generated 7-day report
  (`report-2026-12-05.*` is the earlier 4-round snapshot, kept for
  comparison).
- `metrics.json` — continuity snapshot.

## The story in the data

- **2026-11-30 (round 1):** Perplexity cites 2/10 — both
  source-list only. ChatGPT 0/10, Doubao 0/10.
- **2026-12-01 (round 2):** all three platforms behind login walls.
  30 questions, 0 readable source lists. Recorded as *unmeasured*,
  not 0% — this round is why the denominator discipline exists.
- **2026-12-03 (round 3):** Perplexity 3/10. The two round-1 pages
  upgrade to inline citations; a third page appears once at source
  position 20/20. Doubao's Q10 hits an image captcha → 0/9 with one
  unmeasured.
- **2026-12-05 (round 4):** Perplexity 2/9 (Q10 blocked by the free
  search limit). The 20/20 page is gone; the two durable pages hold,
  one improving to position 3.
- **2026-12-06 (round 5, final):** Perplexity 2/10 — the
  free-search-limit popup appears on Q10 but the answer completes,
  so all 10 are measured. The 20/20 page returns, still list-only
  (10/11); the gold page holds inline at position 6; the childcare
  page, cited three rounds running, drops out.

7-day verdict: Perplexity **9/39 = 23.1%**, ChatGPT **0/40**,
Doubao **0/39** — all 9 citations from Perplexity. Continuity:
page 035 cited **4/4** observable days, page 022 **3/4**, page 013
**2/4**. A single-round snapshot would call all three "cited";
continuity tells you which citations are real — and round 5 is the
proof that even a 3/3 page can drop out.

## Provenance & honesty

Transcribed from the original hand-kept log. Only recorded facts are
encoded: citation outcomes, positions, source counts, inline/list
grading, blocked reasons, and source domains the log names
explicitly. Where the log did not record a source list, `sources`
is empty and the entry note says so — nothing is reconstructed.
Answer texts were not archived, so mention rate is n/a for this
historical import. Competitor share in the demo report therefore
covers recorded sources only; the share math itself is covered by
unit tests with synthetic fixtures.
