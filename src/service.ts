/**
 * Shared operations behind the MCP tools and the CLI. Keeping one service
 * layer means the Agent surface and the terminal surface can never drift
 * apart in methodology.
 */
import { computeChannelMetrics, compareRounds } from "./core/metrics.js";
import { estimateRun } from "./core/pricing.js";
import {
  initProject,
  listRoundIds,
  loadAllRounds,
  loadConfig,
  loadQuestions,
  loadRound,
  makeRoundId,
  saveFixFile,
  saveQuestions,
  saveReport,
  saveRound,
} from "./core/project.js";
import { generateQuestionTemplates, validateQuestions } from "./core/questions.js";
import type {
  Competitor,
  CostEstimate,
  Intent,
  ProjectConfig,
  Question,
  Round,
} from "./core/types.js";
import { renderHtml } from "./report/html.js";
import { renderMarkdown } from "./report/markdown.js";
import { buildReportModel } from "./report/model.js";
import { resolveRunner } from "./runners/index.js";
import {
  importManualEntries,
  manualChannel,
  platformFromChannel,
  type ManualEntry,
} from "./runners/manual.js";
import { todayIso, type RunnerContext } from "./runners/types.js";
import { checkSite, type SiteCheckResult } from "./site-check/check.js";
import { buildFixPlan, type FixPlan } from "./site-check/fixes.js";

export interface InitInput {
  brand: string;
  aliases?: string[];
  domains: string[];
  competitors?: Competitor[];
  locale?: string;
}

export async function opInitProject(projectDir: string, input: InitInput) {
  const config = await initProject(projectDir, {
    brand: input.brand,
    aliases: input.aliases ?? [],
    domains: input.domains,
    competitors: input.competitors ?? [],
    locale: input.locale ?? "en",
  });
  return {
    projectDir,
    config,
    summary: `Project initialized for ${config.brand} (${config.domains.join(", ")}). Next: set a question set (geo_set_questions).`,
  };
}

export async function opSetQuestions(
  projectDir: string,
  input: { questions?: Question[]; template?: { category: string; count?: number } },
) {
  const config = await loadConfig(projectDir);
  let questions = input.questions ?? [];
  if (input.template) {
    questions = generateQuestionTemplates(config, input.template.category, input.template.count ?? 20);
  }
  if (questions.length === 0) {
    throw new Error("No questions provided. Pass questions[] or a template {category, count}.");
  }
  const validation = validateQuestions(questions, config);
  if (!validation.valid) {
    return {
      saved: false,
      validation,
      summary: `Question set rejected: ${validation.errors.length} polluted/invalid question(s). Fix them and retry — polluted questions invalidate the measurement.`,
    };
  }
  await saveQuestions(projectDir, { questions, updatedAt: new Date().toISOString() });
  return {
    saved: true,
    validation,
    questionCount: questions.length,
    summary: `Saved ${questions.length} questions (brand ${validation.intentDistribution.brand} / category ${validation.intentDistribution.category} / comparison ${validation.intentDistribution.comparison} / scenario ${validation.intentDistribution.scenario}). ${validation.warnings.length} warning(s).`,
  };
}

export async function opEstimateCost(
  projectDir: string,
  input: { platforms: string[]; samples?: number },
): Promise<{ estimates: CostEstimate[]; totalUsd: number | null; summary: string }> {
  const config = await loadConfig(projectDir);
  const { questions } = await loadQuestions(projectDir);
  const channels = input.platforms.map((p) => resolveRunner(p).channel);
  const { estimates, totalUsd } = estimateRun(channels, questions.length, input.samples ?? 1, config);
  return {
    estimates,
    totalUsd,
    summary: `Estimated cost for ${questions.length} questions × ${input.samples ?? 1} sample(s): ${totalUsd === null ? "unknown (unpriced channel)" : `$${totalUsd.toFixed(4)}`}. Prices verified 2026-12-05; your actual bill comes from the provider.`,
  };
}

export async function opRunAudit(
  projectDir: string,
  input: {
    platforms: string[];
    samples?: number;
    questionIds?: string[];
    confirmCost?: boolean;
    date?: string;
  },
  ctx: RunnerContext = {},
) {
  const config = await loadConfig(projectDir);
  const { questions: allQuestions } = await loadQuestions(projectDir);
  const questions = input.questionIds
    ? allQuestions.filter((q) => input.questionIds!.includes(q.id))
    : allQuestions;
  if (questions.length === 0) throw new Error("Question set is empty. Set questions first.");
  const samples = input.samples ?? 1;
  const runners = input.platforms.map((p) => resolveRunner(p));

  const { estimates, totalUsd } = estimateRun(
    runners.map((r) => r.channel),
    questions.length,
    samples,
    config,
  );
  if (!input.confirmCost) {
    return {
      ran: false,
      estimates,
      totalUsd,
      summary: `Cost confirmation required before spending API budget. Estimated total: ${totalUsd === null ? "unknown" : `$${totalUsd.toFixed(4)}`}. Re-run with confirmCost=true (or --yes) to proceed.`,
    };
  }

  const date = input.date ?? todayIso();
  const existing = await listRoundIds(projectDir);
  const rounds: { roundId: string; channel: string; metrics: ReturnType<typeof computeChannelMetrics> }[] = [];

  for (const runner of runners) {
    const { results, rawResponses } = await runner.run(questions, samples, ctx);
    const round: Round = {
      id: makeRoundId(date, runner.channel, existing),
      date,
      channel: runner.channel,
      platform: runner.platform,
      samples,
      results,
      createdAt: new Date().toISOString(),
    };
    existing.push(round.id);
    await saveRound(projectDir, round, rawResponses);
    rounds.push({ roundId: round.id, channel: runner.channel, metrics: computeChannelMetrics(round, config) });
  }

  const summaryLines = rounds.map(
    (r) =>
      `${r.channel}: citation rate ${r.metrics.citationRate === null ? "n/a" : (r.metrics.citationRate * 100).toFixed(1) + "%"} (${r.metrics.citedQuestions}/${r.metrics.measuredQuestions} measured), ${r.metrics.unmeasured.length} unmeasured`,
  );
  return { ran: true, rounds, estimates, totalUsd, summary: summaryLines.join("; ") };
}

export async function opImportManual(
  projectDir: string,
  input: { platformLabel: string; date?: string; entries: ManualEntry[]; note?: string },
) {
  const config = await loadConfig(projectDir);
  const { questions } = await loadQuestions(projectDir);
  const channel = manualChannel(input.platformLabel);
  const results = importManualEntries(input.entries, new Set(questions.map((q) => q.id)));
  const date = input.date ?? todayIso();
  const existing = await listRoundIds(projectDir);
  const round: Round = {
    id: makeRoundId(date, channel, existing),
    date,
    channel,
    platform: platformFromChannel(channel),
    samples: 1,
    results,
    createdAt: new Date().toISOString(),
    note: input.note,
  };
  await saveRound(projectDir, round);
  const metrics = computeChannelMetrics(round, config);
  return {
    roundId: round.id,
    channel,
    metrics,
    summary: `Imported ${results.length} manual entries into ${channel} (${date}): citation rate ${metrics.citationRate === null ? "n/a" : (metrics.citationRate * 100).toFixed(1) + "%"} (${metrics.citedQuestions}/${metrics.measuredQuestions} measured), ${metrics.unmeasured.length} unmeasured. Manual channels are never merged with API channels.`,
  };
}

export async function opGetMetrics(
  projectDir: string,
  input: { roundId?: string; channel?: string },
) {
  const config = await loadConfig(projectDir);
  const rounds = await loadAllRounds(projectDir);
  if (rounds.length === 0) throw new Error("No rounds yet. Run an audit or import manual data first.");
  const selected = input.roundId
    ? rounds.filter((r) => r.id === input.roundId)
    : [rounds[rounds.length - 1]];
  if (selected.length === 0) throw new Error(`Round not found: ${input.roundId}`);
  const channels = selected
    .map((r) => computeChannelMetrics(r, config))
    .filter((c) => !input.channel || c.channel === input.channel);
  return {
    roundIds: selected.map((r) => r.id),
    channels,
    summary: channels
      .map(
        (c) =>
          `${c.channel}: citation ${c.citationRate === null ? "n/a" : (c.citationRate * 100).toFixed(1) + "%"} (${c.citedQuestions}/${c.measuredQuestions}), inline ${c.inlineRate === null ? "n/a" : (c.inlineRate * 100).toFixed(1) + "%"}, mention ${c.mentionRate === null ? "n/a" : (c.mentionRate * 100).toFixed(1) + "%"} (${c.mentionedQuestions}/${c.mentionDenominator})`,
      )
      .join("; "),
  };
}

export async function opCompareRounds(
  projectDir: string,
  input: { roundA: string; roundB: string },
) {
  const config = await loadConfig(projectDir);
  const all = await loadAllRounds(projectDir);
  const a = await loadRound(projectDir, input.roundA);
  const b = await loadRound(projectDir, input.roundB);
  const comparison = compareRounds([a], [b], all, config);
  return {
    comparison,
    summary: comparison.channels
      .map(
        (c) =>
          `${c.channel}: ${c.citationRateA === null ? "n/a" : (c.citationRateA * 100).toFixed(1) + "%"} → ${c.citationRateB === null ? "n/a" : (c.citationRateB * 100).toFixed(1) + "%"} (gained ${c.gainedQuestions.length}, lost ${c.lostQuestions.length})`,
      )
      .join("; "),
  };
}

export async function opCheckSite(
  projectDir: string,
  input: { url?: string },
  fetchFn: typeof fetch = fetch,
): Promise<{ check: SiteCheckResult; summary: string }> {
  const config = await loadConfig(projectDir);
  const check = await checkSite(input.url ?? `https://${config.domains[0]}`, fetchFn);
  return {
    check,
    summary:
      check.issues.length === 0
        ? `Public-surface check clean for ${check.siteUrl} (llms.txt ${check.llmsTxt.exists ? "present" : "missing"}, sitemap ${check.sitemap.urlCount} URLs).`
        : `${check.issues.length} issue(s) for ${check.siteUrl}: ${check.issues.map((i) => i.title).join("; ")}.`,
  };
}

export async function opSuggestFixes(
  projectDir: string,
  input: { url?: string },
  fetchFn: typeof fetch = fetch,
): Promise<{ fixPlan: FixPlan; draftPaths: string[]; summary: string }> {
  const config = await loadConfig(projectDir);
  const { questions } = await loadQuestions(projectDir);
  const check = await checkSite(input.url ?? `https://${config.domains[0]}`, fetchFn);
  const fixPlan = buildFixPlan(config, check, questions);
  const draftPaths: string[] = [];
  for (const draft of fixPlan.drafts) {
    draftPaths.push(await saveFixFile(projectDir, draft.name, draft.content));
  }
  return {
    fixPlan,
    draftPaths,
    summary: `${fixPlan.actions.length} action(s), ${draftPaths.length} draft file(s) written to .citewatch/fixes/. Drafts are for review — citewatch never modifies your site.`,
  };
}

export async function opGenerateReport(
  projectDir: string,
  input: {
    roundIds?: string[];
    format?: "md" | "html" | "both";
    includeSiteCheck?: boolean;
    siteUrl?: string;
  },
  fetchFn: typeof fetch = fetch,
) {
  const config = await loadConfig(projectDir);
  const { questions } = await loadQuestions(projectDir);
  const all = await loadAllRounds(projectDir);
  if (all.length === 0) throw new Error("No rounds yet. Run an audit or import manual data first.");
  const rounds = input.roundIds ? all.filter((r) => input.roundIds!.includes(r.id)) : all;
  if (rounds.length === 0) throw new Error("None of the requested rounds exist.");

  let siteCheck: SiteCheckResult | undefined;
  let fixPlan: FixPlan | undefined;
  if (input.includeSiteCheck) {
    const url = input.siteUrl ?? `https://${config.domains[0]}`;
    siteCheck = await checkSite(url, fetchFn);
    fixPlan = buildFixPlan(config, siteCheck, questions);
    for (const draft of fixPlan.drafts) await saveFixFile(projectDir, draft.name, draft.content);
  }

  const model = buildReportModel(config, questions, rounds, { siteCheck, fixPlan });
  const format = input.format ?? "both";
  const stamp = model.roundDates[model.roundDates.length - 1] ?? todayIso();
  const paths: string[] = [];
  if (format === "md" || format === "both") {
    paths.push(await saveReport(projectDir, `report-${stamp}.md`, renderMarkdown(model)));
  }
  if (format === "html" || format === "both") {
    paths.push(await saveReport(projectDir, `report-${stamp}.html`, renderHtml(model)));
  }
  const latestByChannel = new Map<string, (typeof model.channels)[number]>();
  for (const c of model.channels) latestByChannel.set(c.channel, c);
  const headline = [...latestByChannel.values()]
    .map(
      (c) =>
        `${c.channel} ${c.citationRate === null ? "n/a" : (c.citationRate * 100).toFixed(1) + "%"} (${c.citedQuestions}/${c.measuredQuestions})`,
    )
    .join("; ");
  return {
    paths,
    model,
    summary: `Report written: ${paths.join(", ")}. Headline: ${headline}. Continuity: cited on ${model.continuity.citedDates.length}/${model.continuity.observableDates.length} observable days.`,
  };
}

export async function opListRounds(projectDir: string) {
  const rounds = await loadAllRounds(projectDir);
  const list = rounds.map((r) => ({
    id: r.id,
    date: r.date,
    channel: r.channel,
    platform: r.platform,
    questions: new Set(r.results.map((x) => x.questionId)).size,
    ok: r.results.filter((x) => x.status === "ok").length,
    blocked: r.results.filter((x) => x.status === "blocked").length,
    error: r.results.filter((x) => x.status === "error").length,
  }));
  return { rounds: list, summary: `${list.length} round(s) stored.` };
}

export type { Intent, ProjectConfig, Question };
