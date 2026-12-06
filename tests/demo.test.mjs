import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { computeContinuity } from "../dist/core/metrics.js";
import { loadAllRounds, loadConfig } from "../dist/core/project.js";

/**
 * The spec's hard acceptance (§12.3), updated to the final 7-day
 * totals: importing the 5 historical rounds must reproduce the
 * hand-kept log — observable days 4 (2026-12-01 fully blocked and
 * excluded), 035 cited 4/4, 022 cited 3/4, 013 cited 2/4.
 * Requires `npm run demo` to have built examples/aiunlockhub/project.
 */
const here = path.dirname(fileURLToPath(import.meta.url));
const projectDir = path.join(here, "..", "examples", "aiunlockhub", "project");

test("demo data reproduces the hand-kept continuity numbers", async () => {
  const config = await loadConfig(projectDir);
  const rounds = await loadAllRounds(projectDir);
  assert.equal(rounds.length, 15);
  const cont = computeContinuity(rounds, config);
  assert.deepEqual(cont.observableDates, ["2026-11-30", "2026-12-03", "2026-12-05", "2026-12-06"]);
  assert.deepEqual(cont.citedDates, ["2026-11-30", "2026-12-03", "2026-12-05", "2026-12-06"]);
  const page = (slug) => cont.perPage.find((p) => p.key.includes(slug));
  assert.equal(page("035-huangjin-qihuo").citedDates.length, 4);
  assert.equal(page("035-huangjin-qihuo").observableDates.length, 4);
  assert.equal(page("022-yuer-butie-3600").citedDates.length, 3);
  assert.equal(page("022-yuer-butie-3600").observableDates.length, 4);
  assert.equal(page("013-a-gu-1127").citedDates.length, 2);
  assert.equal(page("013-a-gu-1127").observableDates.length, 4);
});

test("demo report files exist and carry denominators", async () => {
  const md = await readFile(
    path.join(here, "..", "examples", "aiunlockhub", "report-2026-12-06.md"),
    "utf8",
  );
  assert.match(md, /manual:perplexity-web \(2026-12-06\)/);
  assert.match(md, /2\/10/);
  assert.match(md, /022-yuer-butie-3600/);
  const html = await readFile(
    path.join(here, "..", "examples", "aiunlockhub", "report-2026-12-06.html"),
    "utf8",
  );
  assert.ok(!/<script[^>]+src=/.test(html));
});
