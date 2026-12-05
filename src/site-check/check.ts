/**
 * Site readiness light-check: public surfaces only (llms.txt, robots.txt,
 * sitemap, sampled pages' structured data). It checks the user's own
 * site files — the same public files any crawler may read — and never
 * touches third-party consumer surfaces.
 */
export interface SiteIssue {
  id: string;
  severity: "high" | "medium" | "low";
  title: string;
  evidence: string;
  detail: string;
}

export interface SiteCheckResult {
  siteUrl: string;
  checkedAt: string;
  llmsTxt: { exists: boolean; url: string; linkCount: number };
  robots: { exists: boolean; url: string; aiBots: Record<string, "allowed" | "blocked" | "unspecified"> };
  sitemap: { exists: boolean; url: string | null; urlCount: number; urls: string[] };
  sampledPages: {
    url: string;
    hasJsonLd: boolean;
    hasFaqSchema: boolean;
    visibleTextLength: number;
    likelyJsRendered: boolean;
  }[];
  issues: SiteIssue[];
}

export const AI_BOTS = [
  "GPTBot",
  "OAI-SearchBot",
  "ChatGPT-User",
  "ClaudeBot",
  "Claude-SearchBot",
  "PerplexityBot",
  "Perplexity-User",
  "CCBot",
  "Google-Extended",
  "Bytespider",
  "Applebot-Extended",
];

type FetchFn = typeof fetch;

async function fetchText(
  fetchFn: FetchFn,
  url: string,
): Promise<{ ok: boolean; status: number; text: string }> {
  try {
    const res = await fetchFn(url, { redirect: "follow" });
    const text = res.ok ? await res.text() : "";
    return { ok: res.ok, status: res.status, text };
  } catch {
    return { ok: false, status: 0, text: "" };
  }
}

export function parseRobots(robotsText: string): Record<string, "allowed" | "blocked" | "unspecified"> {
  const groups = new Map<string, { allow: string[]; disallow: string[] }>();
  let current: string[] = [];
  for (const rawLine of robotsText.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, "").trim();
    if (!line) continue;
    const [fieldRaw, ...rest] = line.split(":");
    const field = fieldRaw.trim().toLowerCase();
    const value = rest.join(":").trim();
    if (field === "user-agent") {
      current = [value];
      if (!groups.has(value)) groups.set(value, { allow: [], disallow: [] });
    } else if (field === "allow" || field === "disallow") {
      for (const ua of current) {
        const g = groups.get(ua);
        if (g) g[field].push(value);
      }
    }
  }
  const verdict = (ua: string): "allowed" | "blocked" | "unspecified" => {
    const g = groups.get(ua) ?? groups.get("*");
    if (!g) return "unspecified";
    if (g.disallow.includes("/")) return "blocked";
    return "allowed";
  };
  const out: Record<string, "allowed" | "blocked" | "unspecified"> = {};
  for (const bot of AI_BOTS) out[bot] = verdict(bot);
  return out;
}

export function extractSitemapUrls(xml: string): string[] {
  const urls: string[] = [];
  for (const m of xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)) urls.push(m[1]);
  return urls;
}

export function countMarkdownLinks(text: string): number {
  return [...text.matchAll(/\[[^\]]*\]\((https?:\/\/[^)]+)\)/g)].length;
}

export function analyzePageHtml(html: string): {
  hasJsonLd: boolean;
  hasFaqSchema: boolean;
  visibleTextLength: number;
  likelyJsRendered: boolean;
} {
  const hasJsonLd = /application\/ld\+json/i.test(html);
  const hasFaqSchema = /"@type"\s*:\s*"FAQPage"/.test(html);
  const textOnly = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const scriptCount = [...html.matchAll(/<script[\s>]/gi)].length;
  return {
    hasJsonLd,
    hasFaqSchema,
    visibleTextLength: textOnly.length,
    likelyJsRendered: textOnly.length < 500 && scriptCount >= 3,
  };
}

export async function checkSite(siteUrl: string, fetchFn: FetchFn = fetch): Promise<SiteCheckResult> {
  const origin = new URL(siteUrl).origin;
  const issues: SiteIssue[] = [];

  const llms = await fetchText(fetchFn, `${origin}/llms.txt`);
  const llmsLinkCount = llms.ok ? countMarkdownLinks(llms.text) : 0;
  if (!llms.ok) {
    issues.push({
      id: "llms-missing",
      severity: "medium",
      title: "llms.txt not found",
      evidence: `${origin}/llms.txt (HTTP ${llms.status || "unreachable"})`,
      detail:
        "No llms.txt at the site root. It is cheap to add and some AI crawlers read it; a draft can be generated from your sitemap (geo_suggest_fixes).",
    });
  }

  const robots = await fetchText(fetchFn, `${origin}/robots.txt`);
  const aiBots = robots.ok ? parseRobots(robots.text) : Object.fromEntries(AI_BOTS.map((b) => [b, "unspecified" as const]));
  const blockedBots = Object.entries(aiBots).filter(([, v]) => v === "blocked").map(([k]) => k);
  if (blockedBots.length > 0) {
    issues.push({
      id: "robots-blocks-ai",
      severity: "high",
      title: "robots.txt blocks AI crawlers",
      evidence: `${origin}/robots.txt`,
      detail: `Blocked: ${blockedBots.join(", ")}. A crawler that cannot fetch your pages cannot cite them. Allow the search/citation bots you want citations from.`,
    });
  }

  // Sitemap: robots.txt Sitemap: lines first, then the conventional path.
  let sitemapUrl: string | null = null;
  let sitemapUrls: string[] = [];
  const robotsSitemaps = robots.ok
    ? [...robots.text.matchAll(/^\s*sitemap:\s*(\S+)/gim)].map((m) => m[1])
    : [];
  const candidates = [...robotsSitemaps, `${origin}/sitemap.xml`, `${origin}/sitemap-index.xml`];
  for (const candidate of candidates) {
    const sm = await fetchText(fetchFn, candidate);
    if (!sm.ok) continue;
    sitemapUrl = candidate;
    const locs = extractSitemapUrls(sm.text);
    // Sitemap index: follow one level of child sitemaps (bounded).
    const childSitemaps = locs.filter((u) => /sitemap[^/]*\.xml/i.test(u));
    if (childSitemaps.length > 0 && locs.length === childSitemaps.length) {
      for (const child of childSitemaps.slice(0, 5)) {
        const childRes = await fetchText(fetchFn, child);
        if (childRes.ok) sitemapUrls.push(...extractSitemapUrls(childRes.text));
      }
    } else {
      sitemapUrls = locs;
    }
    break;
  }
  if (!sitemapUrl) {
    issues.push({
      id: "sitemap-missing",
      severity: "medium",
      title: "No sitemap found",
      evidence: `${origin}/sitemap.xml`,
      detail: "No sitemap.xml (or robots.txt Sitemap: entry) was reachable. Search and AI crawlers discover pages slower without one.",
    });
  }
  if (llms.ok && sitemapUrls.length > 0 && llmsLinkCount < sitemapUrls.length * 0.5) {
    issues.push({
      id: "llms-incomplete",
      severity: "low",
      title: "llms.txt covers only part of the sitemap",
      evidence: `${origin}/llms.txt`,
      detail: `llms.txt lists ${llmsLinkCount} links but the sitemap has ${sitemapUrls.length} URLs. Newer pages missing from llms.txt are invisible to llms.txt readers.`,
    });
  }

  const sampledPages: SiteCheckResult["sampledPages"] = [];
  const sample = sitemapUrls.slice(0, 5);
  for (const url of sample) {
    const page = await fetchText(fetchFn, url);
    if (!page.ok) continue;
    sampledPages.push({ url, ...analyzePageHtml(page.text) });
  }
  if (sampledPages.length > 0 && sampledPages.every((p) => !p.hasJsonLd)) {
    issues.push({
      id: "no-jsonld",
      severity: "medium",
      title: "No JSON-LD structured data on sampled pages",
      evidence: sampledPages[0].url,
      detail: "None of the sampled pages carry JSON-LD. Article/FAQ structured data helps engines parse your answers; geo_suggest_fixes can draft FAQ JSON-LD.",
    });
  }
  if (sampledPages.length > 0 && sampledPages.every((p) => !p.hasFaqSchema)) {
    issues.push({
      id: "no-faq-schema",
      severity: "low",
      title: "No FAQPage schema on sampled pages",
      evidence: sampledPages[0].url,
      detail: "Question-shaped content with FAQPage schema is easier for answer engines to lift verbatim. Consider adding FAQ blocks to key pages.",
    });
  }
  const jsPages = sampledPages.filter((p) => p.likelyJsRendered);
  if (jsPages.length > 0) {
    issues.push({
      id: "js-rendered",
      severity: "high",
      title: "Sampled pages appear to depend on JavaScript rendering",
      evidence: jsPages[0].url,
      detail: `Visible text in raw HTML is very short (${jsPages[0].visibleTextLength} chars) while scripts are present. Many AI crawlers do not execute JavaScript; server-render or prerender the main content.`,
    });
  }

  return {
    siteUrl: origin,
    checkedAt: new Date().toISOString(),
    llmsTxt: { exists: llms.ok, url: `${origin}/llms.txt`, linkCount: llmsLinkCount },
    robots: { exists: robots.ok, url: `${origin}/robots.txt`, aiBots },
    sitemap: { exists: !!sitemapUrl, url: sitemapUrl, urlCount: sitemapUrls.length, urls: sitemapUrls },
    sampledPages,
    issues,
  };
}
