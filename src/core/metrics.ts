/**
 * Metrics: per-channel citation/mention rates with strict denominators,
 * competitor share of voice, multi-round continuity, round comparison.
 *
 * Denominator discipline (the core of the methodology):
 * - Only `ok` results count. `blocked`/`error` results are listed as
 *   unmeasured and never scored as zero.
 * - Rates are computed per channel; channels are never merged.
 * - A date is "observable" only if at least one result that day is `ok`.
 */
import { analyzeResult } from "./detect.js";
import type {
  ChannelComparison,
  ChannelMetrics,
  CitedPageSummary,
  ContinuityEntry,
  ContinuityReport,
  ProjectConfig,
  QuestionOutcome,
  Round,
  RoundComparison,
  RoundMetrics,
  ShareEntry,
} from "./types.js";

function rate(numerator: number, denominator: number): number | null {
  return denominator > 0 ? numerator / denominator : null;
}

export function computeChannelMetrics(round: Round, config: ProjectConfig): ChannelMetrics {
  const analyses = round.results.map((r) => analyzeResult(r, config));
  const questionIds = [...new Set(round.results.map((r) => r.questionId))];

  const perQuestion: QuestionOutcome[] = [];
  const unmeasured: ChannelMetrics["unmeasured"] = [];

  for (const qid of questionIds) {
    const rs = analyses.filter((a) => a.questionId === qid);
    const ok = rs.filter((a) => a.status === "ok");
    const rawForQ = round.results.filter((r) => r.questionId === qid);
    if (ok.length === 0) {
      const first = rawForQ[0];
      unmeasured.push({
        questionId: qid,
        status: first?.status ?? "error",
        reason: first?.error ?? first?.note,
      });
      perQuestion.push({
        questionId: qid,
        measured: false,
        okSamples: 0,
        citedSamples: 0,
        inlineSamples: 0,
        mentioned: null,
        bestPosition: null,
        sourceCount: null,
        citedPages: [],
        competitorsCited: [],
      });
      continue;
    }
    const citedSamples = ok.filter((a) => a.cited).length;
    const inlineSamples = ok.filter((a) => a.inline).length;
    const mentionKnown = ok.filter((a) => a.mentioned !== null);
    const mentioned =
      mentionKnown.length === 0 ? null : mentionKnown.some((a) => a.mentioned === true);
    const positions = ok.map((a) => a.position).filter((p): p is number => p !== null);
    const pages = [...new Set(ok.flatMap((a) => a.citedPages.map((p) => p.url)))];
    const comps = [...new Set(ok.flatMap((a) => a.competitorHits.map((h) => h.competitor)))];
    perQuestion.push({
      questionId: qid,
      measured: true,
      okSamples: ok.length,
      citedSamples,
      inlineSamples,
      mentioned,
      bestPosition: positions.length ? Math.min(...positions) : null,
      sourceCount: ok[0].sourceCount,
      citedPages: pages,
      competitorsCited: comps,
    });
  }

  const measured = perQuestion.filter((q) => q.measured);
  const citedQuestions = measured.filter((q) => q.citedSamples > 0).length;
  const citedMajority = measured.filter((q) => q.citedSamples * 2 > q.okSamples).length;
  const inlineQuestions = measured.filter((q) => q.inlineSamples > 0).length;
  const mentionKnownQ = measured.filter((q) => q.mentioned !== null);
  const mentionedQuestions = mentionKnownQ.filter((q) => q.mentioned === true).length;

  // Competitor share of voice: every recorded citation slot counts once.
  const okAnalyses = analyses.filter((a) => a.status === "ok");
  let brandSlots = 0;
  const compSlots = new Map<string, number>();
  const otherSlots = new Map<string, number>();
  let totalSlots = 0;
  for (const a of okAnalyses) {
    totalSlots += a.sourceClasses.length;
    for (const sc of a.sourceClasses) {
      if (sc.kind === "brand") brandSlots += 1;
      else if (sc.kind === "competitor" && sc.competitor) {
        compSlots.set(sc.competitor, (compSlots.get(sc.competitor) ?? 0) + 1);
      } else {
        otherSlots.set(sc.host, (otherSlots.get(sc.host) ?? 0) + 1);
      }
    }
  }

  const share: ShareEntry[] = [];
  if (totalSlots > 0) {
    share.push({
      key: "__brand__",
      label: config.brand,
      slots: brandSlots,
      share: brandSlots / totalSlots,
      isBrand: true,
      isCompetitor: false,
    });
    for (const comp of config.competitors) {
      const slots = compSlots.get(comp.name) ?? 0;
      share.push({
        key: `competitor:${comp.name}`,
        label: comp.name,
        slots,
        share: slots / totalSlots,
        isBrand: false,
        isCompetitor: true,
      });
    }
    for (const [host, slots] of [...otherSlots.entries()].sort((a, b) => b[1] - a[1])) {
      share.push({
        key: host,
        label: host,
        slots,
        share: slots / totalSlots,
        isBrand: false,
        isCompetitor: false,
      });
    }
  }

  const competitorOnlyQuestions = measured
    .filter((q) => q.citedSamples === 0 && q.competitorsCited.length > 0)
    .map((q) => ({ questionId: q.questionId, competitors: q.competitorsCited }));

  // Cited pages summary.
  const pageMap = new Map<string, CitedPageSummary>();
  for (const a of okAnalyses) {
    for (const p of a.citedPages) {
      const cur = pageMap.get(p.url) ?? {
        url: p.url,
        citations: 0,
        inlineCitations: 0,
        bestPosition: p.position,
        questionIds: [],
      };
      cur.citations += 1;
      if (p.inline) cur.inlineCitations += 1;
      cur.bestPosition = Math.min(cur.bestPosition, p.position);
      if (!cur.questionIds.includes(a.questionId)) cur.questionIds.push(a.questionId);
      pageMap.set(p.url, cur);
    }
  }

  return {
    channel: round.channel,
    platform: round.platform,
    date: round.date,
    questionsTotal: questionIds.length,
    measuredQuestions: measured.length,
    unmeasured,
    citedQuestions,
    citationRate: rate(citedQuestions, measured.length),
    citedMajorityQuestions: citedMajority,
    citationRateMajority: rate(citedMajority, measured.length),
    inlineQuestions,
    inlineRate: rate(inlineQuestions, measured.length),
    mentionDenominator: mentionKnownQ.length,
    mentionedQuestions,
    mentionRate: rate(mentionedQuestions, mentionKnownQ.length),
    competitorShare: share,
    competitorOnlyQuestions,
    citedPages: [...pageMap.values()].sort((a, b) => b.citations - a.citations),
    perQuestion,
  };
}

export function computeRoundMetrics(rounds: Round[], config: ProjectConfig): RoundMetrics[] {
  // Group rounds by id (a round id may span channels in future; today 1:1).
  return rounds.map((r) => ({
    roundId: r.id,
    date: r.date,
    channels: [computeChannelMetrics(r, config)],
  }));
}

/**
 * Continuity across rounds: for each question and each cited page, the
 * share of observable dates on which it was cited. A date is observable
 * for a question when the question has at least one ok result that date
 * (in any channel). A page inherits the observable dates of the
 * questions that cited it at least once.
 */
export function computeContinuity(rounds: Round[], config: ProjectConfig): ContinuityReport {
  const observableDates = [
    ...new Set(
      rounds
        .filter((r) => r.results.some((x) => x.status === "ok"))
        .map((r) => r.date),
    ),
  ].sort();

  const questionObservable = new Map<string, Set<string>>();
  const questionCited = new Map<string, Set<string>>();
  const pageCited = new Map<string, Set<string>>();
  const pageQuestions = new Map<string, Set<string>>();
  const citedDatesSet = new Set<string>();

  for (const round of rounds) {
    for (const result of round.results) {
      if (result.status !== "ok") continue;
      const a = analyzeResult(result, config);
      if (!questionObservable.has(a.questionId)) questionObservable.set(a.questionId, new Set());
      questionObservable.get(a.questionId)!.add(round.date);
      if (a.cited) {
        if (!questionCited.has(a.questionId)) questionCited.set(a.questionId, new Set());
        questionCited.get(a.questionId)!.add(round.date);
        citedDatesSet.add(round.date);
        for (const p of a.citedPages) {
          if (!pageCited.has(p.url)) pageCited.set(p.url, new Set());
          pageCited.get(p.url)!.add(round.date);
          if (!pageQuestions.has(p.url)) pageQuestions.set(p.url, new Set());
          pageQuestions.get(p.url)!.add(a.questionId);
        }
      }
    }
  }

  const perQuestion: ContinuityEntry[] = [...questionObservable.entries()]
    .map(([qid, obs]) => {
      const cited = questionCited.get(qid) ?? new Set<string>();
      const observableDatesForQ = [...obs].sort();
      return {
        key: qid,
        kind: "question" as const,
        citedDates: [...cited].sort(),
        observableDates: observableDatesForQ,
        ratio: observableDatesForQ.length ? cited.size / observableDatesForQ.length : null,
      };
    })
    .sort((a, b) => a.key.localeCompare(b.key));

  const perPage: ContinuityEntry[] = [...pageCited.entries()]
    .map(([url, cited]) => {
      const obs = new Set<string>();
      for (const qid of pageQuestions.get(url) ?? []) {
        for (const d of questionObservable.get(qid) ?? []) obs.add(d);
      }
      const observableDatesForPage = [...obs].sort();
      return {
        key: url,
        kind: "page" as const,
        citedDates: [...cited].sort(),
        observableDates: observableDatesForPage,
        ratio: observableDatesForPage.length ? cited.size / observableDatesForPage.length : null,
      };
    })
    .sort((a, b) => (b.ratio ?? 0) - (a.ratio ?? 0) || a.key.localeCompare(b.key));

  return {
    observableDates,
    citedDates: [...citedDatesSet].sort(),
    perPage,
    perQuestion,
  };
}

export function compareRounds(
  roundsA: Round[],
  roundsB: Round[],
  allRounds: Round[],
  config: ProjectConfig,
): RoundComparison {
  const metricsA = new Map<string, ChannelMetrics>();
  const metricsB = new Map<string, ChannelMetrics>();
  for (const r of roundsA) metricsA.set(r.channel, computeChannelMetrics(r, config));
  for (const r of roundsB) metricsB.set(r.channel, computeChannelMetrics(r, config));

  const channels: ChannelComparison[] = [];
  for (const channel of new Set([...metricsA.keys(), ...metricsB.keys()])) {
    const a = metricsA.get(channel);
    const b = metricsB.get(channel);
    const citedSet = (m?: ChannelMetrics) =>
      new Set((m?.perQuestion ?? []).filter((q) => q.citedSamples > 0).map((q) => q.questionId));
    const setA = citedSet(a);
    const setB = citedSet(b);
    const pagesA = new Set((a?.citedPages ?? []).map((p) => p.url));
    const pagesB = new Set((b?.citedPages ?? []).map((p) => p.url));
    const posOf = (m: ChannelMetrics | undefined, qid: string) =>
      m?.perQuestion.find((q) => q.questionId === qid)?.bestPosition ?? null;
    const allQ = new Set([
      ...(a?.perQuestion ?? []).map((q) => q.questionId),
      ...(b?.perQuestion ?? []).map((q) => q.questionId),
    ]);
    channels.push({
      channel,
      citationRateA: a?.citationRate ?? null,
      citationRateB: b?.citationRate ?? null,
      citationRateDelta:
        a?.citationRate != null && b?.citationRate != null
          ? b.citationRate - a.citationRate
          : null,
      gainedQuestions: [...setB].filter((q) => !setA.has(q)).sort(),
      lostQuestions: [...setA].filter((q) => !setB.has(q)).sort(),
      positionChanges: [...allQ]
        .map((qid) => ({ questionId: qid, from: posOf(a, qid), to: posOf(b, qid) }))
        .filter((c) => c.from !== c.to)
        .sort((x, y) => x.questionId.localeCompare(y.questionId)),
      newCitedPages: [...pagesB].filter((p) => !pagesA.has(p)).sort(),
      lostCitedPages: [...pagesA].filter((p) => !pagesB.has(p)).sort(),
    });
  }

  return {
    roundA: roundsA.map((r) => r.id).join(","),
    roundB: roundsB.map((r) => r.id).join(","),
    channels,
    continuity: computeContinuity(allRounds, config),
  };
}
