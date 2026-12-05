import assert from "node:assert/strict";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import {
  opEstimateCost,
  opGenerateReport,
  opGetMetrics,
  opImportManual,
  opInitProject,
  opRunAudit,
  opSetQuestions,
} from "../dist/service.js";

async function freshProject() {
  const dir = await mkdtemp(path.join(tmpdir(), "citewatch-test-"));
  await opInitProject(dir, {
    brand: "Acme",
    domains: ["acme.com"],
    competitors: [{ name: "Rival", domains: ["rival.io"] }],
    locale: "en",
  });
  await opSetQuestions(dir, {
    questions: [
      { id: "q1", text: "Best widgets?", intent: "category" },
      { id: "q2", text: "Widget pricing?", intent: "category" },
    ],
  });
  return dir;
}

test("end-to-end: init → questions → manual import → metrics → report", async () => {
  const dir = await freshProject();
  const imported = await opImportManual(dir, {
    platformLabel: "doubao-app",
    date: "2026-12-05",
    entries: [
      {
        questionId: "q1",
        answerText: "Acme and Rival both make widgets.",
        sources: [
          { url: "https://rival.io/guide" },
          { url: "https://acme.com/widgets" },
        ],
        inlineUrls: ["https://acme.com/widgets"],
      },
      { questionId: "q2", status: "blocked", error: "captcha" },
    ],
  });
  assert.equal(imported.channel, "manual:doubao-app");
  assert.equal(imported.metrics.citationRate, 1); // 1/1 measured, q2 unmeasured
  assert.equal(imported.metrics.measuredQuestions, 1);
  assert.equal(imported.metrics.unmeasured.length, 1);

  const metrics = await opGetMetrics(dir, {});
  assert.match(metrics.summary, /manual:doubao-app/);

  const report = await opGenerateReport(dir, { format: "both" });
  assert.equal(report.paths.length, 2);
  const md = await readFile(report.paths.find((p) => p.endsWith(".md")), "utf8");
  assert.match(md, /## Conclusion/);
  assert.match(md, /1\/1/);
  assert.match(md, /Unmeasured/);
  assert.match(md, /Methodology/);
  const html = await readFile(report.paths.find((p) => p.endsWith(".html")), "utf8");
  assert.match(html, /<!DOCTYPE html>/);
  // Single-file guarantee: no external resources.
  assert.ok(!/<script[^>]+src=/.test(html));
  assert.ok(!/<link[^>]+href=/.test(html));
  assert.ok(!/<img[^>]+src=/.test(html));
});

test("run gate: without cost confirmation nothing is spent", async () => {
  const dir = await freshProject();
  const estimate = await opEstimateCost(dir, { platforms: ["perplexity"], samples: 1 });
  assert.ok(estimate.totalUsd > 0);
  const run = await opRunAudit(dir, { platforms: ["perplexity"], confirmCost: false });
  assert.equal(run.ran, false);
  assert.match(run.summary, /Cost confirmation required/);
});

test("polluted question set is rejected through the service layer", async () => {
  const dir = await freshProject();
  const r = await opSetQuestions(dir, {
    questions: [{ id: "q1", text: "acme.com 好不好用？", intent: "brand" }],
  });
  assert.equal(r.saved, false);
  assert.ok(r.validation.errors.length > 0);
});
