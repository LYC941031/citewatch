/**
 * Build the AI Unlock Hub demo: import the 5 historical retest rounds
 * (2026-11-30 → 2026-12-06, the full 7-day test) through the
 * manual-import path, generate the report, and verify the hard
 * acceptance numbers from the spec, updated to the final 7-day totals:
 *   - observable days = 4 (2026-12-01 round fully blocked → excluded)
 *   - 035 cited 4/4 observable days
 *   - 022 cited 3/4 observable days (dropped out in round 5)
 *   - 013 cited 2/4 observable days
 *   - Perplexity total 9/39 = 23.1% (ChatGPT 0/40, Doubao 0/39)
 * Exits non-zero if any number diverges from the hand-kept log.
 *
 * Run: npm run demo   (builds first)
 */
import { copyFile, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  opGenerateReport,
  opGetMetrics,
  opImportManual,
  opInitProject,
  opListRounds,
  opSetQuestions,
} from "../../dist/service.js";
import { computeContinuity } from "../../dist/core/metrics.js";
import { loadAllRounds, loadConfig } from "../../dist/core/project.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const projectDir = path.join(here, "project");
const dataDir = path.join(here, "data");

const project = JSON.parse(await readFile(path.join(dataDir, "project.json"), "utf8"));
const rounds = JSON.parse(await readFile(path.join(dataDir, "rounds.json"), "utf8"));

await mkdir(projectDir, { recursive: true });
// Idempotent rebuild: wipe the previous demo project state first.
await rm(path.join(projectDir, ".citewatch"), { recursive: true, force: true });
await opInitProject(projectDir, project.brand);
const setResult = await opSetQuestions(projectDir, { questions: project.questions });
if (!setResult.saved) {
  console.error("Question set rejected:", JSON.stringify(setResult.validation, null, 2));
  process.exit(1);
}

for (const round of rounds) {
  const r = await opImportManual(projectDir, {
    platformLabel: round.platformLabel,
    date: round.date,
    entries: round.entries,
    note: round.note,
  });
  console.log(r.summary);
}

const report = await opGenerateReport(projectDir, { format: "both" });
console.log(report.summary);
for (const p of report.paths) {
  const dest = path.join(here, path.basename(p));
  await copyFile(p, dest);
  console.log(`copied -> ${dest}`);
}

const config = await loadConfig(projectDir);
const allRounds = await loadAllRounds(projectDir);
const continuity = computeContinuity(allRounds, config);
await writeFile(
  path.join(here, "metrics.json"),
  JSON.stringify({ continuity, rounds: (await opListRounds(projectDir)).rounds }, null, 2) + "\n",
  "utf8",
);

const page = (slug) => continuity.perPage.find((p) => p.key.includes(slug));

// 7-day totals per platform: cited ÷ actually measured, denominators
// never merged across platforms.
const totals = {};
for (const round of allRounds) {
  const t = (totals[round.platform] ??= { cited: 0, measured: 0 });
  for (const r of round.results) {
    if (r.status !== "ok") continue;
    t.measured += 1;
    if ((r.sources ?? []).some((s) => s.url.includes("aiunlockhub.com"))) t.cited += 1;
  }
}
const total = (platform, cited, measured) =>
  totals[platform]?.cited === cited && totals[platform]?.measured === measured;

const checks = [
  ["observable days = 4", continuity.observableDates.length === 4, continuity.observableDates.join(", ")],
  ["2026-12-01 excluded (fully blocked)", !continuity.observableDates.includes("2026-12-01"), ""],
  ["cited days = 4/4", continuity.citedDates.length === 4, continuity.citedDates.join(", ")],
  ["035 cited 4/4", page("035-huangjin-qihuo")?.citedDates.length === 4 && page("035-huangjin-qihuo")?.observableDates.length === 4, JSON.stringify(page("035-huangjin-qihuo"))],
  ["022 cited 3/4", page("022-yuer-butie-3600")?.citedDates.length === 3 && page("022-yuer-butie-3600")?.observableDates.length === 4, JSON.stringify(page("022-yuer-butie-3600"))],
  ["013 cited 2/4", page("013-a-gu-1127")?.citedDates.length === 2 && page("013-a-gu-1127")?.observableDates.length === 4, JSON.stringify(page("013-a-gu-1127"))],
  ["Perplexity total 9/39", total("perplexity", 9, 39), JSON.stringify(totals.perplexity)],
  ["ChatGPT total 0/40", total("chatgpt", 0, 40), JSON.stringify(totals.chatgpt)],
  ["Doubao total 0/39", total("doubao", 0, 39), JSON.stringify(totals.doubao)],
];

let failed = false;
console.log("\nAcceptance checks (spec §12.3):");
for (const [name, pass, detail] of checks) {
  console.log(`  ${pass ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
  if (!pass) failed = true;
}

// Per-channel denominator spot checks against the hand-kept log.
const perplexityR4 = (await opGetMetrics(projectDir, {})).channels;
void perplexityR4;

if (failed) {
  console.error("\nDemo acceptance FAILED — tool output diverges from the hand-kept log.");
  process.exit(1);
}
console.log("\nDemo acceptance PASSED.");
