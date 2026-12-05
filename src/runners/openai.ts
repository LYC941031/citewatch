/**
 * OpenAI Responses API runner (web_search tool).
 *
 * POST https://api.openai.com/v1/responses with tools:[{type:"web_search"}].
 * The response's message content carries `url_citation` annotations
 * (url/title/start_index/end_index) — those are inline citations by
 * construction. The web_search_call output item may also list consulted
 * sources; those extend the source list beyond the inline ones.
 * API key: OPENAI_API_KEY (environment only).
 *
 * Honest-channel note: this measures the API surface, not the ChatGPT
 * app surface. Results are labelled api:openai-web_search and are never
 * merged with manual:chatgpt-app data.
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

interface ResponsesAnnotation {
  type?: string;
  url?: string;
  title?: string;
  start_index?: number;
  end_index?: number;
}

interface ResponsesOutputItem {
  type?: string;
  action?: { sources?: { url?: string; title?: string }[] };
  content?: {
    type?: string;
    text?: string;
    annotations?: ResponsesAnnotation[];
  }[];
}

interface ResponsesResponse {
  output?: ResponsesOutputItem[];
  usage?: { input_tokens?: number; output_tokens?: number };
  error?: { message?: string };
}

export function parseResponsesResponse(
  data: ResponsesResponse,
  questionId: string,
  sampleIndex: number,
): RawResult {
  let answerText = "";
  const inlineUrls: string[] = [];
  const seenInline = new Set<string>();
  const sourceMap = new Map<string, CitationSource>();

  const addSource = (url?: string, title?: string) => {
    if (!url) return;
    const normalized = normalizeUrl(url);
    if (!normalized || sourceMap.has(normalized)) return;
    sourceMap.set(normalized, { url, title });
  };

  for (const item of data.output ?? []) {
    if (item.type === "web_search_call") {
      for (const s of item.action?.sources ?? []) addSource(s.url, s.title);
    }
    if (item.type === "message") {
      for (const part of item.content ?? []) {
        if (part.type === "output_text" && part.text) answerText += part.text;
        for (const ann of part.annotations ?? []) {
          if (ann.type !== "url_citation" || !ann.url) continue;
          addSource(ann.url, ann.title);
          const normalized = normalizeUrl(ann.url);
          if (normalized && !seenInline.has(normalized)) {
            seenInline.add(normalized);
            inlineUrls.push(ann.url);
          }
        }
      }
    }
  }

  const sources = [...sourceMap.values()];
  return {
    questionId,
    sampleIndex,
    status: "ok",
    answerText,
    sources,
    inlineUrls,
    sourceCount: sources.length,
    usage: {
      inputTokens: data.usage?.input_tokens,
      outputTokens: data.usage?.output_tokens,
      requests: 1,
    },
    collectedAt: nowIso(),
  };
}

export const openaiRunner: Runner = {
  channel: "api:openai-web_search",
  platform: "openai",
  apiKeyEnv: "OPENAI_API_KEY",
  available: true,
  async run(questions: Question[], samples: number, ctx: RunnerContext): Promise<RunnerOutput> {
    const env = ctx.env ?? process.env;
    const apiKey = env.OPENAI_API_KEY;
    if (!apiKey) {
      throw new Error(
        "OPENAI_API_KEY is not set. citewatch reads API keys from the environment only; export OPENAI_API_KEY and retry.",
      );
    }
    const fetchFn = ctx.fetchFn ?? fetch;
    const model = ctx.model ?? env.CITEWATCH_OPENAI_MODEL ?? "gpt-4o-mini";
    const results: RawResult[] = [];
    const rawResponses: Record<string, unknown> = {};

    for (const q of questions) {
      for (let s = 0; s < samples; s += 1) {
        const key = `${q.id}#${s}`;
        try {
          const res = await fetchWithTimeout(
            fetchFn,
            "https://api.openai.com/v1/responses",
            {
              method: "POST",
              headers: {
                Authorization: `Bearer ${apiKey}`,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                model,
                input: q.text,
                tools: [{ type: "web_search" }],
                tool_choice: "auto",
              }),
            },
            ctx.timeoutMs,
          );
          const bodyText = await res.text();
          let data: ResponsesResponse | undefined;
          try {
            data = JSON.parse(bodyText) as ResponsesResponse;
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
              error: `OpenAI API HTTP ${res.status}: ${bodyText.slice(0, 300)}`,
              collectedAt: nowIso(),
            });
            continue;
          }
          results.push(parseResponsesResponse(data, q.id, s));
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
