import assert from "node:assert/strict";
import { test } from "node:test";
import {
  analyzeResult,
  detectMention,
  domainOf,
  hostMatchesDomain,
  normalizeUrl,
} from "../dist/core/detect.js";

const config = {
  brand: "Acme",
  aliases: ["Acme Corp"],
  domains: ["acme.com"],
  competitors: [{ name: "Rival", domains: ["rival.io"] }],
  locale: "en",
  createdAt: "2026-12-05T00:00:00Z",
};

test("normalizeUrl unifies scheme, www, tracking params, trailing slash", () => {
  assert.equal(normalizeUrl("http://www.Acme.com/pricing/?utm_source=x&b=2&a=1#frag"), "https://acme.com/pricing?a=1&b=2");
  assert.equal(normalizeUrl("https://acme.com"), "https://acme.com/");
  assert.equal(normalizeUrl("acme.com/docs/"), "https://acme.com/docs");
  assert.equal(normalizeUrl("not a url"), null);
  assert.equal(normalizeUrl(""), null);
});

test("domain matching covers subdomains but not lookalikes", () => {
  assert.equal(domainOf("https://blog.acme.com/x"), "blog.acme.com");
  assert.ok(hostMatchesDomain("blog.acme.com", "acme.com"));
  assert.ok(hostMatchesDomain("acme.com", "acme.com"));
  assert.ok(!hostMatchesDomain("notacme.com", "acme.com"));
  assert.ok(!hostMatchesDomain("acme.com.evil.com", "acme.com"));
});

test("analyzeResult grades inline vs list-only and records position", () => {
  const result = {
    questionId: "q1",
    sampleIndex: 0,
    status: "ok",
    answerText: "Acme is a solid pick [2].",
    sources: [
      { url: "https://rival.io/guide", title: "Rival guide" },
      { url: "https://acme.com/pricing", title: "Acme pricing" },
      { url: "https://blog.acme.com/post", title: "Acme blog" },
    ],
    inlineUrls: ["https://www.acme.com/pricing/"],
    collectedAt: "2026-12-05T00:00:00Z",
  };
  const a = analyzeResult(result, config);
  assert.equal(a.cited, true);
  assert.equal(a.inline, true);
  assert.equal(a.position, 2);
  assert.equal(a.sourceCount, 3);
  assert.equal(a.citedPages.length, 2);
  assert.equal(a.citedPages.find((p) => p.url.includes("blog")).inline, false);
  assert.equal(a.competitorHits.length, 1);
  assert.equal(a.competitorHits[0].competitor, "Rival");
  assert.equal(a.mentioned, true);
  assert.deepEqual(a.sourceClasses.map((s) => s.kind), ["competitor", "brand", "brand"]);
});

test("analyzeResult honors explicit position and sourceCount (manual logs)", () => {
  const result = {
    questionId: "q7",
    sampleIndex: 0,
    status: "ok",
    sources: [{ url: "https://acme.com/articles/022", position: 5 }],
    inlineUrls: [],
    sourceCount: 10,
    collectedAt: "2026-12-03T00:00:00Z",
  };
  const a = analyzeResult(result, config);
  assert.equal(a.position, 5);
  assert.equal(a.sourceCount, 10);
  assert.equal(a.inline, false);
  assert.equal(a.mentioned, null); // no answer text recorded
});

test("mention detection: word boundaries for Latin, substring for CJK", () => {
  assert.equal(detectMention("AcmeCorp is different", config), false);
  assert.equal(detectMention("Try acme today", config), true);
  assert.equal(detectMention("Acme Corp announced", config), true);
  const zh = { ...config, brand: "珀莱雅", aliases: ["PROYA"] };
  assert.equal(detectMention("推荐珀莱雅的精华", zh), true);
  assert.equal(detectMention("推荐其他品牌", zh), false);
  assert.equal(detectMention(undefined, config), null);
});
