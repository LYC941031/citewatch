/**
 * Planned runners (week 2 of the roadmap — see docs/runners-roadmap.md).
 * The interfaces are frozen so the CLI/MCP surface stays stable; calling
 * run() in v0.1 fails loudly instead of silently producing zeros.
 *
 * DeepSeek: built-in web search (free since 2026-11-18, token cost only).
 * The public docs do not fully specify the citation structure of the
 * chat API response, so the parser must be written against a live
 * response before shipping.
 *
 * Qwen (Alibaba Bailian/DashScope): enable_search / Responses web_search.
 * The DashScope path can return a source list + numbered markers when
 * the right parameters are set; pricing of the search add-on needs a
 * live check before it enters the pricing table.
 */
import type { Runner } from "./types.js";

function notImplemented(name: string): Runner["run"] {
  return async () => {
    throw new Error(
      `${name} runner is planned for v0.2 and is not implemented in v0.1. ` +
        `Use the Perplexity/OpenAI API runners or manual import for this platform in the meantime.`,
    );
  };
}

export const deepseekRunner: Runner = {
  channel: "api:deepseek-search",
  platform: "deepseek",
  apiKeyEnv: "DEEPSEEK_API_KEY",
  available: false,
  unavailableReason: "Planned for v0.2: citation structure needs a live-response parser (see docs/runners-roadmap.md).",
  run: notImplemented("DeepSeek"),
};

export const qwenRunner: Runner = {
  channel: "api:qwen-search",
  platform: "qwen",
  apiKeyEnv: "DASHSCOPE_API_KEY",
  available: false,
  unavailableReason: "Planned for v0.2: search add-on pricing and marker format need a live check (see docs/runners-roadmap.md).",
  run: notImplemented("Qwen"),
};
