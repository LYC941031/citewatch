import { frac, labelsFor, pct, questionText, type ReportModel } from "./model.js";

export function renderMarkdown(model: ReportModel): string {
  const L = labelsFor(model.locale);
  const lines: string[] = [];

  lines.push(`# ${L.title} — ${model.brand}`, "");
  lines.push(
    `- ${model.roundDates.join(", ")} · ${L.generatedBy} · ${model.generatedAt.slice(0, 10)}`,
    "",
  );

  // Conclusion: latest round per channel, denominator always attached.
  lines.push(`## ${L.conclusion}`, "");
  const latestByChannel = new Map<string, (typeof model.channels)[number]>();
  for (const ch of model.channels) latestByChannel.set(ch.channel, ch);
  for (const ch of latestByChannel.values()) {
    lines.push(
      `- **${ch.channel}** (${ch.date}): ${L.citationRate} ${pct(ch.citationRate)} (${frac(ch.citedQuestions, ch.measuredQuestions)}), ${L.inlineRate} ${pct(ch.inlineRate)}, ${L.mentionRate} ${pct(ch.mentionRate)} (${frac(ch.mentionedQuestions, ch.mentionDenominator)})`,
    );
  }
  const cont = model.continuity;
  if (cont.observableDates.length > 0) {
    lines.push(
      `- ${L.continuity}: ${cont.citedDates.length}/${cont.observableDates.length} ${L.observableDays} (${cont.observableDates.join(", ")})`,
    );
  }
  lines.push("");

  // Per-channel table.
  lines.push(`## ${L.perChannel}`, "");
  lines.push(
    `| ${L.channel} | ${L.measured} | ${L.citationRate} | ${L.inlineRate} | ${L.mentionRate} |`,
    "|---|---|---|---|---|",
  );
  for (const ch of model.channels) {
    lines.push(
      `| ${ch.channel} (${ch.date}) | ${frac(ch.measuredQuestions, ch.questionsTotal)} | ${pct(ch.citationRate)} (${frac(ch.citedQuestions, ch.measuredQuestions)}) | ${pct(ch.inlineRate)} (${frac(ch.inlineQuestions, ch.measuredQuestions)}) | ${pct(ch.mentionRate)} (${frac(ch.mentionedQuestions, ch.mentionDenominator)}) |`,
    );
  }
  lines.push("");

  for (const ch of model.channels) {
    lines.push(`### ${ch.channel} (${ch.date})`, "");

    if (ch.competitorShare.length > 0) {
      lines.push(`#### ${L.competitorShare}`, "");
      lines.push(`| ${L.domain} | ${L.slots} | ${L.share} |`, "|---|---|---|");
      for (const s of ch.competitorShare) {
        const tag = s.isBrand ? " ★" : s.isCompetitor ? " (competitor)" : "";
        lines.push(`| ${s.label}${tag} | ${s.slots} | ${pct(s.share)} |`);
      }
      lines.push("");
    }

    if (ch.citedPages.length > 0) {
      lines.push(`#### ${L.citedPages}`, "");
      lines.push(
        `| ${L.page} | ${L.citations} | ${L.inline} | ${L.bestPosition} |`,
        "|---|---|---|---|",
      );
      for (const p of ch.citedPages) {
        lines.push(`| ${p.url} | ${p.citations} | ${p.inlineCitations} | ${p.bestPosition} |`);
      }
      lines.push("");
    }

    if (ch.competitorOnlyQuestions.length > 0) {
      lines.push(`#### ${L.competitorOnly}`, "");
      for (const q of ch.competitorOnlyQuestions) {
        lines.push(`- ${questionText(model.questions, q.questionId)} — ${q.competitors.join(", ")}`);
      }
      lines.push("");
    }

    if (ch.unmeasured.length > 0) {
      lines.push(`#### ${L.unmeasured}`, "");
      lines.push(`| ${L.question} | ${L.reason} |`, "|---|---|");
      for (const u of ch.unmeasured) {
        lines.push(`| ${questionText(model.questions, u.questionId)} | ${u.status}${u.reason ? `: ${u.reason}` : ""} |`);
      }
      lines.push("");
    }
  }

  // Continuity.
  if (cont.perPage.length > 0) {
    lines.push(`## ${L.continuity}`, "");
    lines.push(
      `| ${L.page} | ${L.citedDays} | ${L.observableDays} |`,
      "|---|---|---|",
    );
    for (const p of cont.perPage) {
      lines.push(
        `| ${p.key} | ${p.citedDates.length}/${p.observableDates.length} | ${p.observableDates.join(", ")} |`,
      );
    }
    lines.push("");
  }

  // Site check + fixes.
  if (model.siteCheck) {
    lines.push(`## ${L.siteCheck}`, "");
    if (model.siteCheck.issues.length === 0) {
      lines.push("- No issues found in the public-surface check.", "");
    } else {
      for (const issue of model.siteCheck.issues) {
        lines.push(`- **[${issue.severity}] ${issue.title}** — ${issue.detail} (${issue.evidence})`);
      }
      lines.push("");
    }
  }
  if (model.fixPlan && model.fixPlan.actions.length > 0) {
    lines.push(`## ${L.fixes}`, "");
    for (const action of model.fixPlan.actions) {
      lines.push(`${action.priority}. **${action.title}** — ${action.detail}${action.draftFile ? ` Draft: \`${action.draftFile}\`.` : ""}`);
    }
    lines.push("");
  }

  // Methodology.
  lines.push(`## ${L.methodology}`, "");
  lines.push(`- ${L.scopeNote}`);
  lines.push(
    `- Questions: ${model.questions.length} (brand/category/comparison/scenario intents). Question text is asked verbatim, in a fresh conversation per question, with no links or hints.`,
  );
  lines.push(
    "- Inline citation = the answer text itself points at the source (annotation or [n] marker). Source-list-only appearances are counted separately and ranked by position.",
  );
  lines.push(
    "- Mention = brand name or alias appears in the answer text. Being mentioned is not being cited; the two are reported separately.",
  );
  lines.push("");

  return lines.join("\n");
}
