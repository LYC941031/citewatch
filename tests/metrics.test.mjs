import assert from "node:assert/strict";
import { test } from "node:test";
import {
  compareRounds,
  computeChannelMetrics,
  computeContinuity,
} from "../dist/core/metrics.js";

const config = {
  brand: "Acme",
  aliases: [],
  domains: ["acme.com"],
  competitors: [{ name: "Rival", domains: ["rival.io"] }],
  locale: "en",
  createdAt: "2026-12-05T00:00:00Z",
};

function result(questionId, status, sources = [], extra = {}) {
  return {
    questionId,
    sampleIndex: 0,
    status,
    sources,
    collectedAt: "2026-12-05T00:00:00Z",
    ...extra,
  };
}

function round(id, date, channel, results) {
  return {
    id,
    date,
    channel,
    platform: channel.split(":")[1].split("-")[0],
    samples: 1,
    results,
    createdAt: `${date}T00:00:00Z`,
  };
}

test("denominator discipline: blocked/error are unmeasured, never zero", () => {
  const r = round("r1", "2026-12-05", "api:perplexity-sonar", [
    result("q1", "ok", [{ url: "https://acme.com/a" }], { answerText: "Acme" }),
    result("q2", "ok", [{ url: "https://rival.io/b" }], { answerText: "Rival" }),
    result("q3", "blocked", [], { error: "rate limit" }),
    result("q4", "error", [], { error: "timeout" }),
  ]);
  const m = computeChannelMetrics(r, config);
  assert.equal(m.questionsTotal, 4);
  assert.equal(m.measuredQuestions, 2);
  assert.equal(m.citationRate, 0.5); // 1/2, NOT 1/4
  assert.equal(m.unmeasured.length, 2);
  assert.equal(m.unmeasured.find((u) => u.questionId === "q3").status, "blocked");
  assert.equal(m.mentionRate, 0.5);
  assert.deepEqual(m.competitorOnlyQuestions, [{ questionId: "q2", competitors: ["Rival"] }]);
});

test("fully blocked round: rates are null, not 0%", () => {
  const r = round("r2", "2026-12-01", "manual:doubao-app", [
    result("q1", "blocked", [], { error: "login wall" }),
    result("q2", "blocked", [], { error: "login wall" }),
  ]);
  const m = computeChannelMetrics(r, config);
  assert.equal(m.measuredQuestions, 0);
  assert.equal(m.citationRate, null);
  assert.equal(m.mentionRate, null);
});

test("competitor share counts every recorded citation slot", () => {
  const r = round("r1", "2026-12-05", "api:openai-web_search", [
    result("q1", "ok", [
      { url: "https://acme.com/a" },
      { url: "https://rival.io/b" },
      { url: "https://rival.io/c" },
      { url: "https://news.example.com/d" },
    ]),
    result("q2", "ok", [{ url: "https://acme.com/e" }, { url: "https://news.example.com/f" }]),
  ]);
  const m = computeChannelMetrics(r, config);
  const brand = m.competitorShare.find((s) => s.isBrand);
  const rival = m.competitorShare.find((s) => s.isCompetitor);
  const news = m.competitorShare.find((s) => s.key === "news.example.com");
  assert.equal(brand.slots, 2);
  assert.equal(rival.slots, 2);
  assert.equal(news.slots, 2);
  assert.ok(Math.abs(brand.share - 2 / 6) < 1e-9);
});

test("multi-sample: any-sample and majority rates differ correctly", () => {
  const mk = (s, cited) => ({
    questionId: "q1",
    sampleIndex: s,
    status: "ok",
    sources: cited ? [{ url: "https://acme.com/a" }] : [{ url: "https://rival.io/b" }],
    collectedAt: "2026-12-05T00:00:00Z",
  });
  const r = { ...round("r1", "2026-12-05", "api:perplexity-sonar", [mk(0, true), mk(1, false), mk(2, false)]), samples: 3 };
  const m = computeChannelMetrics(r, config);
  assert.equal(m.citationRate, 1); // cited in at least one sample
  assert.equal(m.citationRateMajority, 0); // but not in a majority
});

test("continuity excludes fully-blocked dates from observable days", () => {
  const rounds = [
    round("a", "2026-11-30", "manual:perplexity-web", [
      result("q7", "ok", [{ url: "https://acme.com/022", position: 5 }], { sourceCount: 10 }),
      result("q5", "ok", [{ url: "https://rival.io/x" }]),
    ]),
    round("b", "2026-12-01", "manual:perplexity-web", [
      result("q7", "blocked", [], { error: "sign-in wall" }),
      result("q5", "blocked", [], { error: "sign-in wall" }),
    ]),
    round("c", "2026-12-03", "manual:perplexity-web", [
      result("q7", "ok", [{ url: "https://acme.com/022", position: 3 }], { sourceCount: 10 }),
      result("q5", "ok", [{ url: "https://acme.com/013", position: 20 }], { sourceCount: 20 }),
    ]),
    round("d", "2026-12-05", "manual:perplexity-web", [
      result("q7", "ok", [{ url: "https://acme.com/022", position: 3 }], { sourceCount: 10 }),
      result("q5", "ok", [{ url: "https://rival.io/y" }]),
    ]),
  ];
  const cont = computeContinuity(rounds, config);
  assert.deepEqual(cont.observableDates, ["2026-11-30", "2026-12-03", "2026-12-05"]);
  const p022 = cont.perPage.find((p) => p.key.endsWith("/022"));
  const p013 = cont.perPage.find((p) => p.key.endsWith("/013"));
  assert.equal(p022.citedDates.length, 3);
  assert.equal(p022.observableDates.length, 3);
  assert.equal(p022.ratio, 1);
  assert.equal(p013.citedDates.length, 1);
  assert.equal(p013.observableDates.length, 3);
});

test("compareRounds reports gained/lost and position changes", () => {
  const a = round("a", "2026-12-03", "api:perplexity-sonar", [
    result("q1", "ok", [{ url: "https://acme.com/a", position: 5 }], { sourceCount: 10 }),
    result("q2", "ok", [{ url: "https://rival.io/b" }]),
  ]);
  const b = round("b", "2026-12-05", "api:perplexity-sonar", [
    result("q1", "ok", [{ url: "https://acme.com/a", position: 3 }], { sourceCount: 10 }),
    result("q2", "ok", [{ url: "https://acme.com/c", position: 7 }], { sourceCount: 10 }),
  ]);
  const cmp = compareRounds([a], [b], [a, b], config);
  const ch = cmp.channels[0];
  assert.equal(ch.citationRateA, 0.5);
  assert.equal(ch.citationRateB, 1);
  assert.deepEqual(ch.gainedQuestions, ["q2"]);
  assert.deepEqual(ch.lostQuestions, []);
  assert.deepEqual(ch.positionChanges.find((c) => c.questionId === "q1"), { questionId: "q1", from: 5, to: 3 });
  assert.deepEqual(ch.newCitedPages, ["https://acme.com/c"]);
});
