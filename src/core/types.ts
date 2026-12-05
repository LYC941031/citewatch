/**
 * citewatch core types.
 *
 * Methodology invariants baked into these types (from 4 rounds of real
 * citation retests, see docs/methodology.md):
 * - Every result carries a `channel` label (e.g. `api:perplexity-sonar`,
 *   `manual:doubao-app`). Metrics are always computed per channel and
 *   denominators are never merged across channels.
 * - A result that could not be measured is `blocked` or `error`, never a
 *   silent zero. Unmeasured results are excluded from denominators.
 * - Citations are graded: inline (the answer text itself points at the
 *   source) vs source-list only. Position within the source list is kept.
 */

export type Intent = "brand" | "category" | "comparison" | "scenario";

export interface Competitor {
  name: string;
  domains: string[];
}

export interface ProjectConfig {
  brand: string;
  aliases: string[];
  /** Primary domain first; subdomains of any listed domain count as the brand. */
  domains: string[];
  competitors: Competitor[];
  locale: string;
  createdAt: string;
  /** Optional per-channel unit-price overrides (USD), keyed by channel. */
  pricingOverrides?: Record<string, Partial<ChannelPricing>>;
}

export interface Question {
  id: string;
  text: string;
  intent: Intent;
  /** Page the brand hopes gets cited for this question (optional). */
  expectedPage?: string;
  language?: string;
}

export interface QuestionSet {
  questions: Question[];
  updatedAt: string;
}

export type ResultStatus = "ok" | "blocked" | "error";

export interface CitationSource {
  url?: string;
  title?: string;
  /**
   * Explicit 1-based position in the engine's source list. Manual imports
   * from observation logs often record only the position (and total), not
   * every other source; when present it wins over array order.
   */
  position?: number;
}

export interface Usage {
  inputTokens?: number;
  outputTokens?: number;
  requests?: number;
  /** Estimated USD cost of this single result, when computable. */
  costUsd?: number;
}

export interface RawResult {
  questionId: string;
  sampleIndex: number;
  status: ResultStatus;
  answerText?: string;
  sources: CitationSource[];
  /**
   * URLs cited inline in the answer text (annotations / [n] markers mapped
   * back to URLs). A source whose URL appears here is graded "inline";
   * otherwise it is source-list only.
   */
  inlineUrls?: string[];
  /**
   * Total size of the engine's source list when known but not fully
   * recorded (manual imports). Falls back to sources.length.
   */
  sourceCount?: number;
  error?: string;
  usage?: Usage;
  collectedAt: string;
  note?: string;
}

export interface Round {
  id: string;
  /** Measurement date, YYYY-MM-DD. Continuity is computed over dates. */
  date: string;
  /** e.g. "api:perplexity-sonar", "api:openai-web_search", "manual:doubao-app" */
  channel: string;
  platform: string;
  samples: number;
  results: RawResult[];
  createdAt: string;
  note?: string;
}

/** Per-result analysis produced by detect.ts (pure, recomputed on demand). */
export interface ResultAnalysis {
  questionId: string;
  sampleIndex: number;
  status: ResultStatus;
  cited: boolean;
  inline: boolean;
  /** Best (smallest) brand position in the source list, if cited. */
  position: number | null;
  sourceCount: number;
  citedPages: CitedPageHit[];
  /** null when the answer text was not recorded (mention unknowable). */
  mentioned: boolean | null;
  competitorHits: CompetitorHit[];
  /** Normalized domains of every recorded source, in source order. */
  citationDomains: string[];
  /** Per-source classification, aligned with citationDomains. */
  sourceClasses: SourceClass[];
}

export interface SourceClass {
  host: string;
  kind: "brand" | "competitor" | "other";
  competitor?: string;
}

export interface CitedPageHit {
  url: string;
  position: number;
  inline: boolean;
}

export interface CompetitorHit {
  competitor: string;
  url: string;
  position: number;
  inline: boolean;
}

export interface ChannelMetrics {
  channel: string;
  platform: string;
  /** Measurement date of the round these metrics came from. */
  date: string;
  questionsTotal: number;
  /** Questions with at least one ok sample. THE denominator. */
  measuredQuestions: number;
  unmeasured: { questionId: string; status: ResultStatus; reason?: string }[];
  citedQuestions: number;
  /** citedQuestions / measuredQuestions (any-sample). null if denominator 0. */
  citationRate: number | null;
  citedMajorityQuestions: number;
  citationRateMajority: number | null;
  inlineQuestions: number;
  inlineRate: number | null;
  /** Denominator: measured questions with recorded answer text. */
  mentionDenominator: number;
  mentionedQuestions: number;
  mentionRate: number | null;
  competitorShare: ShareEntry[];
  /** Questions where a competitor was cited and the brand was not. */
  competitorOnlyQuestions: { questionId: string; competitors: string[] }[];
  citedPages: CitedPageSummary[];
  perQuestion: QuestionOutcome[];
}

export interface ShareEntry {
  /** Domain, or competitor/brand label group key. */
  key: string;
  label: string;
  slots: number;
  share: number;
  isBrand: boolean;
  isCompetitor: boolean;
}

export interface CitedPageSummary {
  url: string;
  citations: number;
  inlineCitations: number;
  bestPosition: number;
  questionIds: string[];
}

export interface QuestionOutcome {
  questionId: string;
  measured: boolean;
  okSamples: number;
  citedSamples: number;
  inlineSamples: number;
  mentioned: boolean | null;
  bestPosition: number | null;
  sourceCount: number | null;
  citedPages: string[];
  competitorsCited: string[];
}

export interface RoundMetrics {
  roundId: string;
  date: string;
  channels: ChannelMetrics[];
}

export interface ContinuityEntry {
  key: string;
  kind: "page" | "question";
  citedDates: string[];
  observableDates: string[];
  /** citedDates.length / observableDates.length, null when unobservable. */
  ratio: number | null;
}

export interface ContinuityReport {
  /** Dates with at least one ok result in any channel. */
  observableDates: string[];
  /** Dates with at least one brand citation in any channel. */
  citedDates: string[];
  perPage: ContinuityEntry[];
  perQuestion: ContinuityEntry[];
}

export interface RoundComparison {
  roundA: string;
  roundB: string;
  channels: ChannelComparison[];
  continuity: ContinuityReport;
}

export interface ChannelComparison {
  channel: string;
  citationRateA: number | null;
  citationRateB: number | null;
  citationRateDelta: number | null;
  gainedQuestions: string[];
  lostQuestions: string[];
  positionChanges: { questionId: string; from: number | null; to: number | null }[];
  newCitedPages: string[];
  lostCitedPages: string[];
}

export interface ChannelPricing {
  /** USD per API request (search/tool call fee). */
  perRequestUsd: number;
  inputPerMillionUsd: number;
  outputPerMillionUsd: number;
  /** Assumed tokens per question-sample for estimation. */
  assumedInputTokens: number;
  assumedOutputTokens: number;
  note: string;
}

export interface CostEstimate {
  channel: string;
  questions: number;
  samples: number;
  requests: number;
  estimatedUsd: number | null;
  note: string;
}
