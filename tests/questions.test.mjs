import assert from "node:assert/strict";
import { test } from "node:test";
import { generateQuestionTemplates, validateQuestions } from "../dist/core/questions.js";

const config = {
  brand: "Acme",
  aliases: [],
  domains: ["acme.com"],
  competitors: [{ name: "Rival", domains: ["rival.io"] }],
  locale: "zh-CN",
  createdAt: "2026-12-05T00:00:00Z",
};

test("polluted questions are rejected: brand domain, URLs, leading phrases", () => {
  const questions = [
    { id: "q1", text: "acme.com 的价格是多少？", intent: "brand" },
    { id: "q2", text: "看看 https://example.com 这家怎么样？", intent: "category" },
    { id: "q3", text: "去查一下这个站的评价", intent: "category" },
    { id: "q4", text: "这类产品怎么选？", intent: "category" },
  ];
  const v = validateQuestions(questions, config);
  assert.equal(v.valid, false);
  const badIds = new Set(v.errors.map((e) => e.questionId));
  assert.ok(badIds.has("q1") && badIds.has("q2") && badIds.has("q3"));
  assert.ok(!badIds.has("q4"));
});

test("brand name in a category question warns but does not reject", () => {
  const v = validateQuestions(
    [{ id: "q1", text: "Acme 这类产品里算好吗？", intent: "category" }],
    config,
  );
  assert.equal(v.valid, true);
  assert.equal(v.warnings.length, 1);
});

test("duplicate ids and empty text are errors", () => {
  const v = validateQuestions(
    [
      { id: "q1", text: "问题一", intent: "brand" },
      { id: "q1", text: "问题二", intent: "brand" },
      { id: "q3", text: "  ", intent: "brand" },
    ],
    config,
  );
  assert.equal(v.valid, false);
  assert.equal(v.errors.length, 2);
});

test("templates cover all four intents and pass validation", () => {
  const questions = generateQuestionTemplates(config, "护肤精华", 20);
  assert.equal(questions.length, 20);
  const v = validateQuestions(questions, config);
  assert.equal(v.valid, true);
  assert.ok(v.intentDistribution.brand > 0);
  assert.ok(v.intentDistribution.category > 0);
  assert.ok(v.intentDistribution.comparison > 0);
  assert.ok(v.intentDistribution.scenario > 0);
});
