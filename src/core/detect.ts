/**
 * Citation detection: URL/domain normalization, brand & competitor matching,
 * inline vs source-list grading, position extraction, mention detection.
 * All functions are pure so they can be unit-tested and replayed over
 * archived raw responses when detection rules improve.
 */
import type {
  CitedPageHit,
  CompetitorHit,
  ProjectConfig,
  RawResult,
  ResultAnalysis,
} from "./types.js";

const TRACKING_PARAMS = new Set([
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
  "gclid",
  "fbclid",
  "msclkid",
  "mc_cid",
  "mc_eid",
  "ref",
  "ref_src",
  "spm",
  "from",
]);

/**
 * Normalize a URL for comparison: lowercase host, strip leading www.,
 * unify http/https to https, drop default ports, drop tracking params,
 * sort remaining params, drop fragment, normalize trailing slash
 * (root keeps "/", paths lose a single trailing slash).
 * Returns null for unparseable input.
 */
export function normalizeUrl(raw: string): string | null {
  if (!raw || typeof raw !== "string") return null;
  let text = raw.trim();
  if (!text) return null;
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(text)) text = "https://" + text;
  let u: URL;
  try {
    u = new URL(text);
  } catch {
    return null;
  }
  let host = u.hostname.toLowerCase();
  if (host.startsWith("www.")) host = host.slice(4);
  const params = new URLSearchParams();
  const kept: [string, string][] = [];
  for (const [k, v] of u.searchParams.entries()) {
    if (!TRACKING_PARAMS.has(k.toLowerCase())) kept.push([k, v]);
  }
  kept.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : 1));
  for (const [k, v] of kept) params.append(k, v);
  let path = u.pathname || "/";
  if (path.length > 1 && path.endsWith("/")) path = path.slice(0, -1);
  const qs = params.toString();
  return `https://${host}${path}${qs ? "?" + qs : ""}`;
}

/** Extract the normalized host (no www.) from a URL or bare domain. */
export function domainOf(raw: string): string | null {
  const n = normalizeUrl(raw);
  if (!n) return null;
  try {
    return new URL(n).hostname;
  } catch {
    return null;
  }
}

/**
 * True when `host` equals `domain` or is a subdomain of it.
 * Both inputs are normalized (lowercase, www. stripped).
 */
export function hostMatchesDomain(host: string, domain: string): boolean {
  const h = host.toLowerCase().replace(/^www\./, "");
  const d = domain.toLowerCase().replace(/^www\./, "").replace(/\/.*$/, "");
  return h === d || h.endsWith("." + d);
}

export function matchesAnyDomain(host: string, domains: string[]): boolean {
  return domains.some((d) => hostMatchesDomain(host, d));
}

/** Position of a source: explicit position wins, else 1-based array order. */
export function sourcePosition(index: number, explicit?: number): number {
  return explicit && explicit > 0 ? explicit : index + 1;
}

/**
 * Mention detection: brand name or any alias appears in the answer text.
 * Latin-script names match on word boundaries (case-insensitive);
 * CJK names match as substrings. Returns null when no answer text exists.
 */
export function detectMention(
  answerText: string | undefined,
  config: ProjectConfig,
): boolean | null {
  if (answerText === undefined || answerText === null) return null;
  const names = [config.brand, ...config.aliases].filter((n) => n && n.trim());
  const lower = answerText.toLowerCase();
  for (const name of names) {
    const n = name.trim();
    if (!n) continue;
    if (/^[a-zA-Z0-9 .&'-]+$/.test(n)) {
      const escaped = n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const re = new RegExp(`(?<![a-zA-Z0-9])${escaped}(?![a-zA-Z0-9])`, "i");
      if (re.test(answerText)) return true;
    } else if (lower.includes(n.toLowerCase())) {
      return true;
    }
  }
  return false;
}

/** Analyze one raw result against the project config. */
export function analyzeResult(result: RawResult, config: ProjectConfig): ResultAnalysis {
  const inlineSet = new Set<string>();
  for (const u of result.inlineUrls ?? []) {
    const n = normalizeUrl(u);
    if (n) inlineSet.add(n);
  }

  const citedPages: CitedPageHit[] = [];
  const competitorHits: CompetitorHit[] = [];
  const citationDomains: string[] = [];
  const sourceClasses: ResultAnalysis["sourceClasses"] = [];

  result.sources.forEach((src, idx) => {
    if (!src.url) return;
    const normalized = normalizeUrl(src.url);
    if (!normalized) return;
    const host = domainOf(normalized);
    if (!host) return;
    citationDomains.push(host);
    const position = sourcePosition(idx, src.position);
    const inline = inlineSet.has(normalized);
    if (matchesAnyDomain(host, config.domains)) {
      citedPages.push({ url: normalized, position, inline });
      sourceClasses.push({ host, kind: "brand" });
      return;
    }
    let matched: string | undefined;
    for (const comp of config.competitors) {
      if (matchesAnyDomain(host, comp.domains)) {
        competitorHits.push({ competitor: comp.name, url: normalized, position, inline });
        matched = comp.name;
        break;
      }
    }
    sourceClasses.push(
      matched ? { host, kind: "competitor", competitor: matched } : { host, kind: "other" },
    );
  });

  citedPages.sort((a, b) => a.position - b.position);
  const sourceCount =
    result.sourceCount && result.sourceCount > 0
      ? result.sourceCount
      : result.sources.filter((s) => s.url).length;

  return {
    questionId: result.questionId,
    sampleIndex: result.sampleIndex,
    status: result.status,
    cited: citedPages.length > 0,
    inline: citedPages.some((p) => p.inline),
    position: citedPages.length ? citedPages[0].position : null,
    sourceCount,
    citedPages,
    mentioned: result.status === "ok" ? detectMention(result.answerText, config) : null,
    competitorHits,
    citationDomains,
    sourceClasses,
  };
}
