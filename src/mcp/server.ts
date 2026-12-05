/**
 * MCP server (stdio). stdout carries JSON-RPC only — all logging goes to
 * stderr. Tools return structuredContent + a human summary text, and all
 * writes stay inside the project directory (.citewatch/).
 */
import { McpServer } from "@modelcontextprotocol/server";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { z } from "zod";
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
} from "../service.js";

const projectDir = z
  .string()
  .optional()
  .describe("Project directory containing .citewatch/ (default: current working directory)");

function dirOf(value?: string): string {
  return value && value.trim() ? value : process.cwd();
}

function ok(summary: string, structured: Record<string, unknown>) {
  return {
    content: [{ type: "text" as const, text: summary }],
    structuredContent: structured,
  };
}

function fail(err: unknown) {
  const message = err instanceof Error ? err.message : String(err);
  return {
    content: [{ type: "text" as const, text: `Error: ${message}` }],
    structuredContent: { error: message },
    isError: true,
  };
}

const questionSchema = z.object({
  id: z.string(),
  text: z.string(),
  intent: z.enum(["brand", "category", "comparison", "scenario"]),
  expectedPage: z.string().optional(),
  language: z.string().optional(),
});

export function createCitewatchServer(): McpServer {
  const server = new McpServer(
    { name: "citewatch", version: "0.1.0" },
    { capabilities: { tools: {} } },
  );

  server.registerTool(
    "geo_init_project",
    {
      description:
        "Initialize a citewatch project (.citewatch/) for a brand: name, aliases, domains, competitors. Run this first.",
      inputSchema: z.object({
        project_dir: projectDir,
        brand: z.string(),
        aliases: z.array(z.string()).optional(),
        domains: z.array(z.string()).min(1),
        competitors: z
          .array(z.object({ name: z.string(), domains: z.array(z.string()).min(1) }))
          .optional(),
        locale: z.string().optional().describe("e.g. en or zh-CN (report language)"),
      }),
    },
    async (args) => {
      try {
        const r = await opInitProject(dirOf(args.project_dir), {
          brand: args.brand,
          aliases: args.aliases,
          domains: args.domains,
          competitors: args.competitors,
          locale: args.locale,
        });
        return ok(r.summary, { config: r.config as unknown as Record<string, unknown> });
      } catch (err) {
        return fail(err);
      }
    },
  );

  server.registerTool(
    "geo_set_questions",
    {
      description:
        "Write the measurement question set. Rejects polluted questions (brand domain, URLs, leading phrases). Pass questions[] or a template {category, count} to scaffold 20–30 questions across brand/category/comparison/scenario intents.",
      inputSchema: z.object({
        project_dir: projectDir,
        questions: z.array(questionSchema).optional(),
        template: z
          .object({ category: z.string(), count: z.number().int().min(1).max(100).optional() })
          .optional(),
      }),
    },
    async (args) => {
      try {
        const r = await opSetQuestions(dirOf(args.project_dir), {
          questions: args.questions,
          template: args.template,
        });
        return ok(r.summary, {
          saved: r.saved,
          validation: r.validation as unknown as Record<string, unknown>,
        });
      } catch (err) {
        return fail(err);
      }
    },
  );

  server.registerTool(
    "geo_estimate_cost",
    {
      description:
        "Estimate the API cost of a run before spending anything. Always call this before geo_run_audit and show the user the number.",
      inputSchema: z.object({
        project_dir: projectDir,
        platforms: z.array(z.string()).min(1).describe("e.g. [\"perplexity\", \"openai\"]"),
        samples: z.number().int().min(1).max(10).optional(),
      }),
    },
    async (args) => {
      try {
        const r = await opEstimateCost(dirOf(args.project_dir), {
          platforms: args.platforms,
          samples: args.samples,
        });
        return ok(r.summary, {
          estimates: r.estimates as unknown as Record<string, unknown>[],
          totalUsd: r.totalUsd,
        });
      } catch (err) {
        return fail(err);
      }
    },
  );

  server.registerTool(
    "geo_run_audit",
    {
      description:
        "Run API citation measurement (Perplexity Sonar, OpenAI web_search). Requires confirm_cost=true after the user has seen geo_estimate_cost output. Blocked/failed questions are recorded as unmeasured, never zero. API keys come from the environment (PERPLEXITY_API_KEY, OPENAI_API_KEY).",
      inputSchema: z.object({
        project_dir: projectDir,
        platforms: z.array(z.string()).min(1),
        samples: z.number().int().min(1).max(10).optional(),
        question_ids: z.array(z.string()).optional(),
        confirm_cost: z.boolean().optional(),
        date: z.string().optional().describe("Measurement date YYYY-MM-DD (default today)"),
      }),
    },
    async (args) => {
      try {
        const r = await opRunAudit(dirOf(args.project_dir), {
          platforms: args.platforms,
          samples: args.samples,
          questionIds: args.question_ids,
          confirmCost: args.confirm_cost,
          date: args.date,
        });
        return ok(r.summary, {
          ran: r.ran,
          totalUsd: r.totalUsd,
          rounds: (r.rounds ?? []).map((x) => ({ roundId: x.roundId, channel: x.channel })),
        });
      } catch (err) {
        return fail(err);
      }
    },
  );

  server.registerTool(
    "geo_import_manual",
    {
      description:
        "Import manually collected consumer-surface data (Doubao app, ChatGPT app, Perplexity web...). The user asks questions themselves and pastes answers + source lists; citewatch never automates consumer UIs. platform_label like \"doubao-app\" becomes channel manual:doubao-app and is never merged with API channels.",
      inputSchema: z.object({
        project_dir: projectDir,
        platform_label: z.string(),
        date: z.string().optional(),
        note: z.string().optional(),
        entries: z
          .array(
            z.object({
              questionId: z.string(),
              status: z.enum(["ok", "blocked", "error"]).optional(),
              answerText: z.string().optional(),
              sources: z
                .array(
                  z.object({
                    url: z.string().optional(),
                    title: z.string().optional(),
                    position: z.number().int().positive().optional(),
                  }),
                )
                .optional(),
              inlineUrls: z.array(z.string()).optional(),
              sourceCount: z.number().int().positive().optional(),
              error: z.string().optional(),
              note: z.string().optional(),
            }),
          )
          .min(1),
      }),
    },
    async (args) => {
      try {
        const r = await opImportManual(dirOf(args.project_dir), {
          platformLabel: args.platform_label,
          date: args.date,
          entries: args.entries,
          note: args.note,
        });
        return ok(r.summary, { roundId: r.roundId, channel: r.channel });
      } catch (err) {
        return fail(err);
      }
    },
  );

  server.registerTool(
    "geo_get_metrics",
    {
      description:
        "Get metrics for a round (default latest): per-channel citation rate, inline rate, mention rate, competitor share, cited pages, unmeasured list. Denominators are per channel and always shown.",
      inputSchema: z.object({
        project_dir: projectDir,
        round_id: z.string().optional(),
        channel: z.string().optional(),
      }),
    },
    async (args) => {
      try {
        const r = await opGetMetrics(dirOf(args.project_dir), {
          roundId: args.round_id,
          channel: args.channel,
        });
        return ok(r.summary, {
          roundIds: r.roundIds,
          channels: r.channels as unknown as Record<string, unknown>[],
        });
      } catch (err) {
        return fail(err);
      }
    },
  );

  server.registerTool(
    "geo_compare_rounds",
    {
      description:
        "Compare two rounds: citation-rate delta, gained/lost cited questions, position changes, new/lost cited pages, plus continuity (cited days / observable days) across all rounds.",
      inputSchema: z.object({
        project_dir: projectDir,
        round_a: z.string(),
        round_b: z.string(),
      }),
    },
    async (args) => {
      try {
        const r = await opCompareRounds(dirOf(args.project_dir), {
          roundA: args.round_a,
          roundB: args.round_b,
        });
        return ok(r.summary, {
          comparison: r.comparison as unknown as Record<string, unknown>,
        });
      } catch (err) {
        return fail(err);
      }
    },
  );

  server.registerTool(
    "geo_check_site",
    {
      description:
        "Check the site's public readiness surfaces: llms.txt presence/coverage, robots.txt AI-crawler rules, sitemap reachability, sampled pages' JSON-LD/FAQ schema and JS-rendering dependence. Each issue carries evidence.",
      inputSchema: z.object({
        project_dir: projectDir,
        url: z.string().optional().describe("Site URL (default: https://<brand primary domain>)"),
      }),
    },
    async (args) => {
      try {
        const r = await opCheckSite(dirOf(args.project_dir), { url: args.url });
        return ok(r.summary, { check: r.check as unknown as Record<string, unknown> });
      } catch (err) {
        return fail(err);
      }
    },
  );

  server.registerTool(
    "geo_suggest_fixes",
    {
      description:
        "Generate prioritized fix actions and draft files (llms.txt draft, FAQ JSON-LD draft, robots snippet) into .citewatch/fixes/ for the user to review. Never modifies the user's site.",
      inputSchema: z.object({
        project_dir: projectDir,
        url: z.string().optional().describe("Site URL (default: https://<brand primary domain>)"),
      }),
    },
    async (args) => {
      try {
        const r = await opSuggestFixes(dirOf(args.project_dir), { url: args.url });
        return ok(r.summary, {
          actions: r.fixPlan.actions as unknown as Record<string, unknown>[],
          draftPaths: r.draftPaths,
        });
      } catch (err) {
        return fail(err);
      }
    },
  );

  server.registerTool(
    "geo_generate_report",
    {
      description:
        "Generate the citation report (Markdown and/or single-file HTML) with conclusion, per-channel tables with denominators, competitor share, cited pages, unmeasured disclosure, continuity and methodology. Optionally include the site readiness check and fix actions.",
      inputSchema: z.object({
        project_dir: projectDir,
        round_ids: z.array(z.string()).optional(),
        format: z.enum(["md", "html", "both"]).optional(),
        include_site_check: z.boolean().optional(),
        site_url: z.string().optional(),
      }),
    },
    async (args) => {
      try {
        const r = await opGenerateReport(dirOf(args.project_dir), {
          roundIds: args.round_ids,
          format: args.format,
          includeSiteCheck: args.include_site_check,
          siteUrl: args.site_url,
        });
        return ok(r.summary, { paths: r.paths });
      } catch (err) {
        return fail(err);
      }
    },
  );

  server.registerTool(
    "geo_list_rounds",
    {
      description: "List stored measurement rounds (date, channel, question counts, ok/blocked/error tallies).",
      inputSchema: z.object({ project_dir: projectDir }),
    },
    async (args) => {
      try {
        const r = await opListRounds(dirOf(args.project_dir));
        return ok(r.summary, { rounds: r.rounds as unknown as Record<string, unknown>[] });
      } catch (err) {
        return fail(err);
      }
    },
  );

  return server;
}

export function startMcpServer(): void {
  serveStdio(() => createCitewatchServer(), {
    onerror: (err) => {
      process.stderr.write(`citewatch mcp error: ${err.message}\n`);
    },
  });
  process.stderr.write("citewatch MCP server listening on stdio\n");
}
