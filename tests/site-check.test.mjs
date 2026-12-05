import assert from "node:assert/strict";
import { test } from "node:test";
import {
  analyzePageHtml,
  checkSite,
  countMarkdownLinks,
  extractSitemapUrls,
  parseRobots,
} from "../dist/site-check/check.js";
import { buildFaqJsonLdDraft, buildFixPlan, buildLlmsTxtDraft } from "../dist/site-check/fixes.js";

const config = {
  brand: "Acme",
  aliases: [],
  domains: ["acme.com"],
  competitors: [],
  locale: "en",
  createdAt: "2026-12-05T00:00:00Z",
};

test("parseRobots: specific group wins, wildcard applies, Disallow / blocks", () => {
  const verdicts = parseRobots(
    ["User-agent: *", "Disallow: /private", "", "User-agent: GPTBot", "Disallow: /", "", "User-agent: PerplexityBot", "Allow: /"].join("\n"),
  );
  assert.equal(verdicts.GPTBot, "blocked");
  assert.equal(verdicts.PerplexityBot, "allowed");
  assert.equal(verdicts.ClaudeBot, "allowed"); // falls back to * which only blocks /private
});

test("sitemap and llms.txt extraction", () => {
  const xml = `<urlset><url><loc>https://acme.com/a</loc></url><url><loc>https://acme.com/b</loc></url></urlset>`;
  assert.deepEqual(extractSitemapUrls(xml), ["https://acme.com/a", "https://acme.com/b"]);
  assert.equal(countMarkdownLinks("- [A](https://acme.com/a)\n- [B](https://acme.com/b)"), 2);
});

test("analyzePageHtml detects JSON-LD, FAQ schema, JS-rendered pages", () => {
  const rich = `<html><head><script type="application/ld+json">{"@type":"FAQPage"}</script></head><body>${"Real content. ".repeat(60)}</body></html>`;
  const a = analyzePageHtml(rich);
  assert.equal(a.hasJsonLd, true);
  assert.equal(a.hasFaqSchema, true);
  assert.equal(a.likelyJsRendered, false);

  const spa = `<html><body><div id="root"></div><script src="a.js"></script><script src="b.js"></script><script src="c.js"></script></body></html>`;
  const b = analyzePageHtml(spa);
  assert.equal(b.hasJsonLd, false);
  assert.equal(b.likelyJsRendered, true);
});

test("checkSite with mock fetch flags missing llms.txt and blocked bots", async () => {
  const fetchFn = async (url) => {
    const u = String(url);
    if (u.endsWith("/llms.txt")) return new Response("nope", { status: 404 });
    if (u.endsWith("/robots.txt"))
      return new Response("User-agent: GPTBot\nDisallow: /\nSitemap: https://acme.com/sitemap.xml\n", { status: 200 });
    if (u.endsWith("/sitemap.xml"))
      return new Response(`<urlset><url><loc>https://acme.com/a</loc></url></urlset>`, { status: 200 });
    if (u.endsWith("/a"))
      return new Response(`<html><body>${"Hello world content. ".repeat(40)}</body></html>`, { status: 200 });
    return new Response("nope", { status: 404 });
  };
  const check = await checkSite("https://acme.com", fetchFn);
  const ids = check.issues.map((i) => i.id);
  assert.ok(ids.includes("llms-missing"));
  assert.ok(ids.includes("robots-blocks-ai"));
  assert.ok(ids.includes("no-jsonld"));
  assert.equal(check.sitemap.urlCount, 1);

  const plan = buildFixPlan(config, check, [{ id: "q1", text: "Best widgets?", intent: "category" }]);
  const draftNames = plan.drafts.map((d) => d.name);
  assert.ok(draftNames.includes("llms.txt.draft"));
  assert.ok(draftNames.includes("robots-ai-allow.snippet.txt"));
  assert.ok(draftNames.includes("faq-jsonld.draft.html"));
  assert.ok(plan.actions.at(-1).title.includes("Re-measure"));
});

test("drafts contain TODOs instead of fabricated answers", () => {
  const llms = buildLlmsTxtDraft(config, ["https://acme.com/a"]);
  assert.match(llms, /TODO/);
  assert.match(llms, /https:\/\/acme\.com\/a/);
  const faq = buildFaqJsonLdDraft([{ id: "q1", text: "Best widgets?", intent: "category" }]);
  assert.match(faq, /FAQPage/);
  assert.match(faq, /TODO: write the answer/);
});
