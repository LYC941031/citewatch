import assert from "node:assert/strict";
import { test } from "node:test";
import { parseSonarResponse, perplexityRunner } from "../dist/runners/perplexity.js";
import { parseResponsesResponse, openaiRunner } from "../dist/runners/openai.js";
import { importManualEntries, manualChannel } from "../dist/runners/manual.js";
import { resolveRunner } from "../dist/runners/index.js";

const questions = [{ id: "q1", text: "Best widgets?", intent: "category" }];

test("Perplexity parser: citations + [n] markers become inline grading", () => {
  const fixture = {
    choices: [{ message: { content: "Acme leads the pack [2]. Rival is cheaper [1]." } }],
    citations: ["https://rival.io/guide", "https://acme.com/pricing"],
    search_results: [
      { title: "Rival guide", url: "https://rival.io/guide" },
      { title: "Acme pricing", url: "https://acme.com/pricing" },
    ],
    usage: { prompt_tokens: 100, completion_tokens: 50 },
  };
  const r = parseSonarResponse(fixture, "q1", 0);
  assert.equal(r.status, "ok");
  assert.equal(r.sources.length, 2);
  assert.deepEqual(new Set(r.inlineUrls), new Set(["https://rival.io/guide", "https://acme.com/pricing"]));
  assert.equal(r.usage.inputTokens, 100);
});

test("Perplexity runner: HTTP 429 becomes blocked (unmeasured), key from env only", async () => {
  const fetchFn = async () =>
    new Response(JSON.stringify({ error: "rate limited" }), { status: 429 });
  const out = await perplexityRunner.run(questions, 1, {
    fetchFn,
    env: { PERPLEXITY_API_KEY: "test-key" },
  });
  assert.equal(out.results[0].status, "blocked");
  assert.match(out.results[0].error, /429/);

  await assert.rejects(
    () => perplexityRunner.run(questions, 1, { fetchFn, env: {} }),
    /PERPLEXITY_API_KEY is not set/,
  );
});

test("OpenAI parser: url_citation annotations are inline; search sources extend the list", () => {
  const fixture = {
    output: [
      {
        type: "web_search_call",
        action: {
          sources: [
            { url: "https://acme.com/pricing", title: "Acme pricing" },
            { url: "https://news.example.com/story", title: "News" },
          ],
        },
      },
      {
        type: "message",
        content: [
          {
            type: "output_text",
            text: "Acme costs $10.",
            annotations: [
              { type: "url_citation", url: "https://acme.com/pricing", title: "Acme pricing", start_index: 0, end_index: 4 },
            ],
          },
        ],
      },
    ],
    usage: { input_tokens: 9000, output_tokens: 120 },
  };
  const r = parseResponsesResponse(fixture, "q1", 0);
  assert.equal(r.status, "ok");
  assert.equal(r.sources.length, 2);
  assert.deepEqual(r.inlineUrls, ["https://acme.com/pricing"]);
  assert.equal(r.answerText, "Acme costs $10.");
});

test("OpenAI runner: HTTP 500 becomes error, missing key throws", async () => {
  const fetchFn = async () => new Response("boom", { status: 500 });
  const out = await openaiRunner.run(questions, 1, { fetchFn, env: { OPENAI_API_KEY: "k" } });
  assert.equal(out.results[0].status, "error");
  await assert.rejects(() => openaiRunner.run(questions, 1, { fetchFn, env: {} }), /OPENAI_API_KEY/);
});

test("manual channel labels are enforced and normalized", () => {
  assert.equal(manualChannel("doubao-app"), "manual:doubao-app");
  assert.equal(manualChannel("manual:ChatGPT-App"), "manual:chatgpt-app");
  assert.throws(() => manualChannel("doubao app"), /Invalid manual channel/);
  assert.throws(() => manualChannel(""), /Invalid manual channel/);
});

test("manual import rejects unknown question ids", () => {
  assert.throws(
    () => importManualEntries([{ questionId: "nope", sources: [] }], new Set(["q1"])),
    /unknown question id/,
  );
  const ok = importManualEntries(
    [{ questionId: "q1", status: "blocked", error: "captcha" }],
    new Set(["q1"]),
  );
  assert.equal(ok[0].status, "blocked");
});

test("planned runners fail loudly instead of producing zeros", () => {
  assert.throws(() => resolveRunner("deepseek"), /not available in v0.1/);
  assert.throws(() => resolveRunner("qwen"), /not available in v0.1/);
  assert.throws(() => resolveRunner("gemini"), /Unknown runner/);
  assert.equal(resolveRunner("perplexity").channel, "api:perplexity-sonar");
  assert.equal(resolveRunner("api:openai-web_search").platform, "openai");
});
