# Demo: AI Unlock Hub, 4 real retest rounds

This example replays four rounds of real citation measurement
(2025-11-30 → 2025-12-05) against a live content site,
[AI Unlock Hub](https://aiunlockhub.com), across Perplexity,
ChatGPT and Doubao. The same 10 questions were asked verbatim in
fresh conversations each round; every source list was checked by
hand. It is the dataset citewatch's methodology was extracted from.

## Rebuild it

```bash
npm run demo
```

This wipes and rebuilds `project/.citewatch/` from `data/`, imports
all 12 channel-rounds through the manual-import path, regenerates
the report, and asserts the acceptance numbers. It exits non-zero
if the tool's output ever diverges from the hand-kept log.

## What's here

- `data/project.json` — brand config + the 10 questions (each with
  its expected page) + a provenance note.
- `data/rounds.json` — 12 channel-rounds in manual-import format.
- `build-demo.mjs` — the rebuild + verification script.
- `project/` — the built citewatch project (committed so tests pass
  on a fresh clone).
- `report-2025-12-05.md` / `.html` — the generated report.
- `metrics.json` — continuity snapshot.

## The story in the data

- **2025-11-30 (round 1):** Perplexity cites 2/10 — both
  source-list only. ChatGPT 0/10, Doubao 0/10.
- **2025-12-01 (round 2):** all three platforms behind login walls.
  30 questions, 0 readable source lists. Recorded as *unmeasured*,
  not 0% — this round is why the denominator discipline exists.
- **2025-12-03 (round 3):** Perplexity 3/10. The two round-1 pages
  upgrade to inline citations; a third page appears once at source
  position 20/20. Doubao's Q10 hits an image captcha → 0/9 with one
  unmeasured.
- **2025-12-05 (round 4):** Perplexity 2/9 (Q10 blocked by the free
  search limit). The 20/20 page is gone; the two durable pages hold,
  one improving to position 3.

Continuity verdict: pages 022 and 035 cited **3/3** observable days;
page 013 cited **1/3**. A single-round snapshot would call all
three "cited"; continuity tells you which citations are real.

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
