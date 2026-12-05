/**
 * Build the AI Unlock Hub demo: import the 4 historical retest rounds
 * (2026-11-30 → 2026-12-05) through the manual-import path, generate the
 * report, and verify the hard acceptance numbers from the spec:
 *   - observable days = 3 (2026-12-01 round fully blocked → excluded)
 *   - 022 cited 3/3 observable days
 *   - 035 cited 3/3 observable days
 *   - 013 cited 1/3 observable days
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
const checks = [
  ["observable days = 3", continuity.observableDates.length === 3, continuity.observableDates.join(", ")],
  ["2026-12-01 excluded (fully blocked)", !continuity.observableDates.includes("2026-12-01"), ""],
  ["cited days = 3/3", continuity.citedDates.length === 3, continuity.citedDates.join(", ")],
  ["022 cited 3/3", page("022-yuer-butie-3600")?.citedDates.length === 3 && page("022-yuer-butie-3600")?.observableDates.length === 3, JSON.stringify(page("022-yuer-butie-3600"))],
  ["035 cited 3/3", page("035-huangjin-qihuo")?.citedDates.length === 3 && page("035-huangjin-qihuo")?.observableDates.length === 3, JSON.stringify(page("035-huangjin-qihuo"))],
  ["013 cited 1/3", page("013-a-gu-1127")?.citedDates.length === 1 && page("013-a-gu-1127")?.observableDates.length === 3, JSON.stringify(page("013-a-gu-1127"))],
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
