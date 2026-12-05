import { openaiRunner } from "./openai.js";
import { perplexityRunner } from "./perplexity.js";
import { deepseekRunner, qwenRunner } from "./planned.js";
import type { Runner } from "./types.js";

export const RUNNERS: Runner[] = [perplexityRunner, openaiRunner, deepseekRunner, qwenRunner];

export function runnerByChannel(channel: string): Runner | undefined {
  return RUNNERS.find((r) => r.channel === channel);
}

export function runnerByPlatform(platform: string): Runner | undefined {
  return RUNNERS.find((r) => r.platform === platform.toLowerCase());
}

/** Accept "perplexity", "api:perplexity-sonar", "openai", ... */
export function resolveRunner(nameOrChannel: string): Runner {
  const key = nameOrChannel.trim().toLowerCase();
  const runner = runnerByChannel(key) ?? runnerByPlatform(key);
  if (!runner) {
    throw new Error(
      `Unknown runner "${nameOrChannel}". Available: ${RUNNERS.map((r) => `${r.platform} (${r.channel})`).join(", ")}. For consumer apps use manual import.`,
    );
  }
  if (!runner.available) {
    throw new Error(`${runner.platform} runner is not available in v0.1: ${runner.unavailableReason}`);
  }
  return runner;
}
