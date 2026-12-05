#!/usr/bin/env node
/**
 * citewatch CLI.
 *   citewatch init --brand X --domains example.com [--competitors "Name:domain"]
 *   citewatch questions --template --category "skincare" | --file questions.json
 *   citewatch estimate --platforms perplexity,openai [--samples 3]
 *   citewatch run --platforms perplexity,openai --yes
 *   citewatch import --label doubao-app --file entries.json [--date 2026-12-05]
 *   citewatch report [--format md|html|both] [--site-check]
 *   citewatch compare --a <roundId> --b <roundId>
 *   citewatch check --url https://example.com
 *   citewatch list
 *   citewatch mcp            # start the MCP server on stdio
 * Global: --dir <projectDir> (default: cwd)
 */
import { readFile } from "node:fs/promises";
import {
  opCheckSite,
  opCompareRounds,
  opEstimateCost,
  opGenerateReport,
  opGetMetrics,
  opImportManual,
  opInitProject,
  opListRounds,
  opRunAudit,
  opSetQuestions,
  opSuggestFixes,
} from "./service.js";
import { startMcpServer } from "./mcp/server.js";
import type { Competitor, Question } from "./core/types.js";
import type { ManualEntry } from "./runners/manual.js";

function parseArgs(argv: string[]): { command: string; flags: Map<string, string | true> } {
  const [command = "help", ...rest] = argv;
  const flags = new Map<string, string | true>();
  for (let i = 0; i < rest.length; i += 1) {
    const arg = rest[i];
    if (arg.startsWith("--")) {
      const key = arg.slice(2);
      const next = rest[i + 1];
      if (next && !next.startsWith("--")) {
        flags.set(key, next);
        i += 1;
      } else {
        flags.set(key, true);
      }
    }
  }
  return { command, flags };
}

function flagStr(flags: Map<string, string | true>, key: string): string | undefined {
  const v = flags.get(key);
  return typeof v === "string" ? v : undefined;
}

function csv(value?: string): string[] {
  return value ? value.split(",").map((s) => s.trim()).filter(Boolean) : [];
}

function parseCompetitors(value?: string): Competitor[] {
  return csv(value).map((entry) => {
    const [name, domain] = entry.split(":");
    if (!name || !domain) throw new Error(`Competitor must be "Name:domain", got "${entry}"`);
    return { name: name.trim(), domains: [domain.trim()] };
  });
}

const HELP = `citewatch — watch who AI answers cite

Commands:
  init       --brand <name> --domains <a.com,b.com> [--aliases x,y] [--competitors "Name:domain,..."] [--locale zh-CN]
  questions  --template --category <text> [--count 20] | --file <questions.json>
  estimate   --platforms perplexity,openai [--samples 1]
  run        --platforms perplexity,openai [--samples 1] --yes
  import     --label doubao-app --file <entries.json> [--date YYYY-MM-DD]
  metrics    [--round <roundId>]
  compare    --a <roundId> --b <roundId>
  check      --url https://example.com
  fixes      --url https://example.com
  report     [--format md|html|both] [--site-check] [--url https://example.com]
  list
  mcp        start the MCP server (stdio)

Global: --dir <projectDir> (default: current directory)
API keys are read from the environment: PERPLEXITY_API_KEY, OPENAI_API_KEY.`;

async function main(): Promise<void> {
  const { command, flags } = parseArgs(process.argv.slice(2));
  const dir = flagStr(flags, "dir") ?? process.cwd();

  switch (command) {
    case "mcp":
      startMcpServer();
      return;
    case "help":
    case "--help":
    case "-h":
      console.log(HELP);
      return;
    case "init": {
      const brand = flagStr(flags, "brand");
      const domains = csv(flagStr(flags, "domains"));
      if (!brand || domains.length === 0) throw new Error("init requires --brand and --domains");
      const r = await opInitProject(dir, {
        brand,
        aliases: csv(flagStr(flags, "aliases")),
        domains,
        competitors: parseCompetitors(flagStr(flags, "competitors")),
        locale: flagStr(flags, "locale"),
      });
      console.log(r.summary);
      return;
    }
    case "questions": {
      if (flags.has("template")) {
        const category = flagStr(flags, "category");
        if (!category) throw new Error("questions --template requires --category");
        const r = await opSetQuestions(dir, {
          template: { category, count: Number(flagStr(flags, "count") ?? 20) },
        });
        console.log(r.summary);
        for (const w of r.validation.warnings) console.log(`  warning [${w.questionId}]: ${w.message}`);
        return;
      }
      const file = flagStr(flags, "file");
      if (!file) throw new Error("questions requires --template or --file");
      const parsed = JSON.parse(await readFile(file, "utf8")) as Question[] | { questions: Question[] };
      const questions = Array.isArray(parsed) ? parsed : parsed.questions;
      const r = await opSetQuestions(dir, { questions });
      console.log(r.summary);
      for (const e of r.validation.errors) console.log(`  error [${e.questionId}]: ${e.message}`);
      for (const w of r.validation.warnings) console.log(`  warning [${w.questionId}]: ${w.message}`);
      if (!r.saved) process.exitCode = 1;
      return;
    }
    case "estimate": {
      const r = await opEstimateCost(dir, {
        platforms: csv(flagStr(flags, "platforms")),
        samples: Number(flagStr(flags, "samples") ?? 1),
      });
      for (const e of r.estimates) {
        console.log(
          `${e.channel}: ${e.requests} requests, est. ${e.estimatedUsd === null ? "unknown" : `$${e.estimatedUsd.toFixed(4)}`} — ${e.note}`,
        );
      }
      console.log(r.summary);
      return;
    }
    case "run": {
      const r = await opRunAudit(dir, {
        platforms: csv(flagStr(flags, "platforms")),
        samples: Number(flagStr(flags, "samples") ?? 1),
        confirmCost: flags.has("yes"),
        date: flagStr(flags, "date"),
      });
      console.log(r.summary);
      if (!r.ran) process.exitCode = 2;
      return;
    }
    case "import": {
      const label = flagStr(flags, "label");
      const file = flagStr(flags, "file");
      if (!label || !file) throw new Error("import requires --label and --file");
      const entries = JSON.parse(await readFile(file, "utf8")) as ManualEntry[];
      const r = await opImportManual(dir, { platformLabel: label, date: flagStr(flags, "date"), entries });
      console.log(r.summary);
      return;
    }
    case "metrics": {
      const r = await opGetMetrics(dir, { roundId: flagStr(flags, "round"), channel: flagStr(flags, "channel") });
      console.log(r.summary);
      return;
    }
    case "compare": {
      const a = flagStr(flags, "a");
      const b = flagStr(flags, "b");
      if (!a || !b) throw new Error("compare requires --a and --b round ids (see `citewatch list`)");
      const r = await opCompareRounds(dir, { roundA: a, roundB: b });
      console.log(r.summary);
      console.log(
        `Continuity: cited on ${r.comparison.continuity.citedDates.length}/${r.comparison.continuity.observableDates.length} observable days.`,
      );
      for (const p of r.comparison.continuity.perPage) {
        console.log(`  ${p.key}: ${p.citedDates.length}/${p.observableDates.length} days`);
      }
      return;
    }
    case "check": {
      const r = await opCheckSite(dir, { url: flagStr(flags, "url") });
      console.log(r.summary);
      for (const issue of r.check.issues) {
        console.log(`  [${issue.severity}] ${issue.title} — ${issue.detail}`);
      }
      return;
    }
    case "fixes": {
      const r = await opSuggestFixes(dir, { url: flagStr(flags, "url") });
      console.log(r.summary);
      for (const a of r.fixPlan.actions) console.log(`  ${a.priority}. ${a.title}`);
      return;
    }
    case "report": {
      const format = flagStr(flags, "format") as "md" | "html" | "both" | undefined;
      const r = await opGenerateReport(dir, {
        format,
        includeSiteCheck: flags.has("site-check"),
        siteUrl: flagStr(flags, "url"),
      });
      console.log(r.summary);
      return;
    }
    case "list": {
      const r = await opListRounds(dir);
      for (const round of r.rounds) {
        console.log(
          `${round.id}  ${round.date}  ${round.channel}  questions=${round.questions} ok=${round.ok} blocked=${round.blocked} error=${round.error}`,
        );
      }
      console.log(r.summary);
      return;
    }
    default:
      console.error(`Unknown command: ${command}\n\n${HELP}`);
      process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(`citewatch: ${err instanceof Error ? err.message : String(err)}`);
  process.exitCode = 1;
});
