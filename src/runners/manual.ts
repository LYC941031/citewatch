/**
 * Manual import runner: the only supported way to measure consumer
 * surfaces (Doubao app, ChatGPT app, Perplexity web, Google AI
 * Overviews, ...). The user asks the questions themselves and pastes
 * the answers + source lists; citewatch never automates a logged-in
 * consumer UI, never bypasses a login wall or captcha.
 *
 * The channel label is mandatory and must look like
 * `manual:<platform>-<surface>` (e.g. manual:doubao-app,
 * manual:chatgpt-app, manual:perplexity-web). Manual channels are
 * measured and reported separately from API channels — denominators
 * are never merged.
 */
import type { CitationSource, RawResult, ResultStatus } from "../core/types.js";
import { nowIso } from "./types.js";

export interface ManualEntry {
  questionId: string;
  status?: ResultStatus;
  answerText?: string;
  sources?: CitationSource[];
  inlineUrls?: string[];
  sourceCount?: number;
  error?: string;
  note?: string;
}

const CHANNEL_RE = /^manual:[a-z0-9][a-z0-9-]*$/;

export function manualChannel(platformLabel: string): string {
  const label = platformLabel.trim().toLowerCase();
  const channel = label.startsWith("manual:") ? label : `manual:${label}`;
  if (!CHANNEL_RE.test(channel)) {
    throw new Error(
      `Invalid manual channel label "${platformLabel}". Use manual:<platform>-<surface>, e.g. manual:doubao-app.`,
    );
  }
  return channel;
}

export function platformFromChannel(channel: string): string {
  const rest = channel.replace(/^(api|manual):/, "");
  return rest.split("-")[0];
}

export function importManualEntries(
  entries: ManualEntry[],
  validQuestionIds: Set<string>,
): RawResult[] {
  const results: RawResult[] = [];
  for (const entry of entries) {
    if (!validQuestionIds.has(entry.questionId)) {
      throw new Error(
        `Manual import references unknown question id "${entry.questionId}". Import the question set first (geo_set_questions).`,
      );
    }
    const status: ResultStatus = entry.status ?? "ok";
    results.push({
      questionId: entry.questionId,
      sampleIndex: 0,
      status,
      answerText: entry.answerText,
      sources: entry.sources ?? [],
      inlineUrls: entry.inlineUrls,
      sourceCount: entry.sourceCount,
      error: entry.error,
      collectedAt: nowIso(),
      note: entry.note,
    });
  }
  return results;
}
