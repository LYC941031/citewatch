import type { Question, RawResult } from "../core/types.js";

export interface RunnerContext {
  /** Injectable fetch for tests. Defaults to global fetch. */
  fetchFn?: typeof fetch;
  env?: Record<string, string | undefined>;
  /** Model override, when the runner supports one. */
  model?: string;
  timeoutMs?: number;
}

export interface RunnerOutput {
  results: RawResult[];
  /** Raw API responses keyed by `${questionId}#${sampleIndex}` for audit. */
  rawResponses: Record<string, unknown>;
}

export interface Runner {
  /** Channel label written into every result, e.g. "api:perplexity-sonar". */
  channel: string;
  platform: string;
  /** Environment variable holding the API key (API runners only). */
  apiKeyEnv?: string;
  available: boolean;
  unavailableReason?: string;
  run(questions: Question[], samples: number, ctx: RunnerContext): Promise<RunnerOutput>;
}

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function nowIso(): string {
  return new Date().toISOString();
}

export async function fetchWithTimeout(
  fetchFn: typeof fetch,
  url: string,
  init: RequestInit,
  timeoutMs = 60_000,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchFn(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export function statusFromHttp(httpStatus: number): "blocked" | "error" {
  // 429 / 403 / 451: the measurement was refused — that is "unmeasured",
  // not a zero. Everything else is an error; both stay out of denominators.
  if (httpStatus === 429 || httpStatus === 403 || httpStatus === 451) return "blocked";
  return "error";
}
