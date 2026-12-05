/**
 * Cost estimation. Unit prices verified 2026-12-05 (see docs/pricing.md
 * for sources). Prices change; the table carries its verification date
 * and projects may override any figure via config.pricingOverrides.
 */
import type { ChannelPricing, CostEstimate, ProjectConfig } from "./types.js";

export const PRICING_VERIFIED_AT = "2026-12-05";

export const CHANNEL_PRICING: Record<string, ChannelPricing> = {
  "api:perplexity-sonar": {
    // Sonar: $1/M tokens (in+out) + request fee $5–12 per 1k by
    // search_context_size; estimate uses the mid tier ($8/1k).
    perRequestUsd: 0.008,
    inputPerMillionUsd: 1,
    outputPerMillionUsd: 1,
    assumedInputTokens: 800,
    assumedOutputTokens: 600,
    note: "Perplexity Sonar: $1/M tokens + $5–12/1k request fee by search context size (mid tier used). Verified 2026-12-05.",
  },
  "api:openai-web_search": {
    // Responses web_search: $10/1k calls + search-content tokens
    // (mini models bill a fixed 8k input tokens per call).
    perRequestUsd: 0.01,
    inputPerMillionUsd: 0.15,
    outputPerMillionUsd: 0.6,
    assumedInputTokens: 8800,
    assumedOutputTokens: 600,
    note: "OpenAI Responses web_search: $10/1k calls + tokens (mini: fixed 8k search input tokens/call; token prices gpt-4o-mini). Verified 2026-12-05.",
  },
};

export function pricingFor(channel: string, config?: ProjectConfig): ChannelPricing | null {
  const base = CHANNEL_PRICING[channel];
  if (!base) return null;
  const override = config?.pricingOverrides?.[channel];
  return override ? { ...base, ...override } : base;
}

export function estimateCost(
  channel: string,
  questions: number,
  samples: number,
  config?: ProjectConfig,
): CostEstimate {
  const requests = questions * samples;
  if (channel.startsWith("manual:")) {
    return {
      channel,
      questions,
      samples,
      requests: 0,
      estimatedUsd: 0,
      note: "Manual import channel: no API cost (your time only).",
    };
  }
  const pricing = pricingFor(channel, config);
  if (!pricing) {
    return {
      channel,
      questions,
      samples,
      requests,
      estimatedUsd: null,
      note: `No built-in pricing for ${channel} (runner not in v0.1 or price unverified). Check the provider's pricing page.`,
    };
  }
  const perRequest =
    pricing.perRequestUsd +
    (pricing.assumedInputTokens * pricing.inputPerMillionUsd) / 1_000_000 +
    (pricing.assumedOutputTokens * pricing.outputPerMillionUsd) / 1_000_000;
  return {
    channel,
    questions,
    samples,
    requests,
    estimatedUsd: Math.round(perRequest * requests * 10000) / 10000,
    note: pricing.note,
  };
}

export function estimateRun(
  channels: string[],
  questions: number,
  samples: number,
  config?: ProjectConfig,
): { estimates: CostEstimate[]; totalUsd: number | null } {
  const estimates = channels.map((c) => estimateCost(c, questions, samples, config));
  const totalUsd = estimates.some((e) => e.estimatedUsd === null)
    ? null
    : estimates.reduce((sum, e) => sum + (e.estimatedUsd ?? 0), 0);
  return { estimates, totalUsd };
}
