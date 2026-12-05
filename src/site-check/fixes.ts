/**
 * Fix drafts: generated into the project directory for the user to
 * review and apply. citewatch never modifies the user's site itself.
 * Drafts contain TODO placeholders where only the site owner can supply
 * the content (e.g. FAQ answers) — the tool does not fabricate answers.
 */
import type { ProjectConfig, Question } from "../core/types.js";
import { AI_BOTS, type SiteCheckResult } from "./check.js";

export interface FixAction {
  priority: number;
  title: string;
  detail: string;
  draftFile?: string;
}

export interface FixPlan {
  actions: FixAction[];
  drafts: { name: string; content: string }[];
}

export function buildLlmsTxtDraft(
  config: ProjectConfig,
  sitemapUrls: string[],
  titles?: Map<string, string>,
): string {
  const lines: string[] = [
    `# ${config.brand}`,
    "",
    `> TODO: one or two sentences describing what ${config.brand} is and who it serves.`,
    "",
    "## Pages",
    "",
  ];
  for (const url of sitemapUrls) {
    const title = titles?.get(url) ?? (url.replace(/^https?:\/\/[^/]+/, "") || url);
    lines.push(`- [${title}](${url})`);
  }
  lines.push("", "## Notes", "", "- TODO: add licensing / contact / key facts an AI assistant should know.", "");
  return lines.join("\n");
}

export function buildFaqJsonLdDraft(questions: Question[]): string {
  const mainEntity = questions.slice(0, 10).map((q) => ({
    "@type": "Question",
    name: q.text,
    acceptedAnswer: {
      "@type": "Answer",
      text: "TODO: write the answer here. Lead with the dated conclusion number, then explain. Keep it factual — answer engines quote this verbatim.",
    },
  }));
  const json = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity,
  };
  return `<script type="application/ld+json">\n${JSON.stringify(json, null, 2)}\n</script>\n`;
}

export function buildRobotsSnippet(): string {
  const lines = [
    "# Allow AI search/citation crawlers (review before applying).",
    "# Blocking training crawlers (e.g. CCBot) is a separate policy choice.",
    "",
  ];
  for (const bot of AI_BOTS) {
    lines.push(`User-agent: ${bot}`, "Allow: /", "");
  }
  return lines.join("\n");
}

export function buildFixPlan(
  config: ProjectConfig,
  check: SiteCheckResult,
  questions: Question[],
): FixPlan {
  const actions: FixAction[] = [];
  const drafts: FixPlan["drafts"] = [];
  let priority = 1;

  for (const issue of check.issues) {
    actions.push({
      priority: priority++,
      title: issue.title,
      detail: `${issue.detail} (Evidence: ${issue.evidence})`,
    });
  }

  if (!check.llmsTxt.exists || check.issues.some((i) => i.id === "llms-incomplete")) {
    drafts.push({
      name: "llms.txt.draft",
      content: buildLlmsTxtDraft(config, check.sitemap.urls),
    });
    actions.push({
      priority: priority++,
      title: "Publish an llms.txt built from the sitemap",
      detail:
        "Draft generated from your sitemap URLs. Fill in the summary and per-page descriptions, then place it at the site root. Regenerate it whenever pages are added.",
      draftFile: "llms.txt.draft",
    });
  }
  if (check.issues.some((i) => i.id === "robots-blocks-ai")) {
    drafts.push({ name: "robots-ai-allow.snippet.txt", content: buildRobotsSnippet() });
    actions.push({
      priority: priority++,
      title: "Allow AI citation crawlers in robots.txt",
      detail:
        "Snippet generated for the major AI search bots. Review each bot against your policy (training vs search) before applying.",
      draftFile: "robots-ai-allow.snippet.txt",
    });
  }
  if (check.issues.some((i) => i.id === "no-faq-schema" || i.id === "no-jsonld")) {
    drafts.push({ name: "faq-jsonld.draft.html", content: buildFaqJsonLdDraft(questions) });
    actions.push({
      priority: priority++,
      title: "Add FAQ blocks with FAQPage JSON-LD to key pages",
      detail:
        "Draft built from your measurement questions. Write real answers (conclusion number first, with dates and bases), embed the JSON-LD, and mirror the same Q&A visibly on the page.",
      draftFile: "faq-jsonld.draft.html",
    });
  }

  actions.push({
    priority: priority++,
    title: "Re-measure after changes",
    detail:
      "Citations are stochastic: a single round proves little. Re-run the same question set after 3–7 days and compare rounds — continuity over observable days is the metric that matters.",
  });

  return { actions, drafts };
}
