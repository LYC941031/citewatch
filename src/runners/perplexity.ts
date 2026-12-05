/**
 * Perplexity Sonar runner.
 *
 * POST https://api.perplexity.ai/chat/completions with model "sonar".
 * The response carries `citations[]` (URLs) and `search_results[]`
 * (title/url/date); the answer text contains [1][2] markers that map to
 * citations by 1-based index — that is how inline vs list-only grading
 * is derived. API key: PERPLEXITY_API_KEY (environment only).
 */
import { normalizeUrl } from "../core/detect.js";
import type { CitationSource, Question, RawResult } from "../core/types.js";
import {
  fetchWithTimeout,
  nowIso,
  statusFromHttp,
  type Runner,
  type RunnerContext,
  type RunnerOutput,
} from "./types.js";

interface SonarResponse {
  choices?: { message?: { content?: string } }[];
  citations?: string[];
  search_results?: { title?: string; url?: string; date?: string }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number };
}

export function parseSonarResponse(
  data: SonarResponse,
  questionId: string,
  sampleIndex: number,
): RawResult {
  const content = data.choices?.[0]?.message?.content ?? "";
  const citations = data.citations ?? [];
  const searchResults = data.search_results ?? [];

  // Prefer search_results (richer), fall back to bare citations.
  const sources: CitationSource[] =
    searchResults.length > 0
      ? searchResults.map((s) => ({ url: s.url, title: s.title }))
      : citations.map((url) => ({ url }));

  // Inline markers [n] in the answer map to citations[n-1]. When both
  // arrays exist they are index-aligned by the API.
  const urlByIndex: (string | undefined)[] =
    citations.length > 0 ? citations : sources.map((s) => s.url);
  const inlineUrls: string[] = [];
  const seen = new Set<string>();
  for (const match of content.matchAll(/\[(\d{1,3})\]/g)) {
    const idx = Number(match[1]) - 1;
    const url = urlByIndex[idx];
    if (!url) continue;
    const normalized = normalizeUrl(url);
    if (normalized && !seen.has(normalized)) {
      seen.add(normalized);
      inlineUrls.push(url);
    }
  }

  return {
    questionId,
    sampleIndex,
    status: "ok",
    answerText: content,
    sources,
    inlineUrls,
    sourceCount: sources.length,
    usage: {
      inputTokens: data.usage?.prompt_tokens,
      outputTokens: data.usage?.completion_tokens,
      requests: 1,
    },
    collectedAt: nowIso(),
  };
}

export const perplexityRunner: Runner = {
  channel: "api:perplexity-sonar",
  platform: "perplexity",
  apiKeyEnv: "PERPLEXITY_API_KEY",
  available: true,
  async run(questions: Question[], samples: number, ctx: RunnerContext): Promise<RunnerOutput> {
    const env = ctx.env ?? process.env;
    const apiKey = env.PERPLEXITY_API_KEY;
    if (!apiKey) {
      throw new Error(
        "PERPLEXITY_API_KEY is not set. citewatch reads API keys from the environment only; export PERPLEXITY_API_KEY and retry.",
      );
    }
    const fetchFn = ctx.fetchFn ?? fetch;
    const model = ctx.model ?? env.CITEWATCH_PERPLEXITY_MODEL ?? "sonar";
    const results: RawResult[] = [];
    const rawResponses: Record<string, unknown> = {};

    for (const q of questions) {
      for (let s = 0; s < samples; s += 1) {
        const key = `${q.id}#${s}`;
        try {
          const res = await fetchWithTimeout(
            fetchFn,
            "https://api.perplexity.ai/chat/completions",
            {
              method: "POST",
              headers: {
                Authorization: `Bearer ${apiKey}`,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                model,
                messages: [{ role: "user", content: q.text }],
              }),
            },
            ctx.timeoutMs,
          );
          const bodyText = await res.text();
          let data: SonarResponse | undefined;
          try {
            data = JSON.parse(bodyText) as SonarResponse;
          } catch {
            data = undefined;
          }
          rawResponses[key] = data ?? bodyText;
          if (!res.ok || !data) {
            results.push({
              questionId: q.id,
              sampleIndex: s,
              status: statusFromHttp(res.status),
              sources: [],
              error: `Perplexity API HTTP ${res.status}: ${bodyText.slice(0, 300)}`,
              collectedAt: nowIso(),
            });
            continue;
          }
          results.push(parseSonarResponse(data, q.id, s));
        } catch (err) {
          results.push({
            questionId: q.id,
            sampleIndex: s,
            status: "error",
            sources: [],
            error: err instanceof Error ? err.message : String(err),
            collectedAt: nowIso(),
          });
        }
      }
    }
    return { results, rawResponses };
  },
};
