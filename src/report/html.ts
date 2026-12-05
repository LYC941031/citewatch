/**
 * Single-file HTML report: inline CSS only, no external resources,
 * opens by double-click and can be sent to a client as-is.
 */
import { frac, labelsFor, pct, questionText, type ReportModel } from "./model.js";

function esc(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function bar(share: number, isBrand: boolean): string {
  const width = Math.max(0, Math.min(100, share * 100)).toFixed(1);
  const color = isBrand ? "#b8860b" : "#8a8a8a";
  return `<span class="bar"><span class="fill" style="width:${width}%;background:${color}"></span></span>`;
}

export function renderHtml(model: ReportModel): string {
  const L = labelsFor(model.locale);
  const cont = model.continuity;
  const sections: string[] = [];

  sections.push(`<h2>${esc(L.conclusion)}</h2><ul>`);
  const latestByChannel = new Map<string, (typeof model.channels)[number]>();
  for (const ch of model.channels) latestByChannel.set(ch.channel, ch);
  for (const ch of latestByChannel.values()) {
    sections.push(
      `<li><strong>${esc(ch.channel)}</strong> (${esc(ch.date)}): ${esc(L.citationRate)} ${pct(ch.citationRate)} (${frac(ch.citedQuestions, ch.measuredQuestions)}), ${esc(L.inlineRate)} ${pct(ch.inlineRate)}, ${esc(L.mentionRate)} ${pct(ch.mentionRate)} (${frac(ch.mentionedQuestions, ch.mentionDenominator)})</li>`,
    );
  }
  if (cont.observableDates.length > 0) {
    sections.push(
      `<li>${esc(L.continuity)}: ${cont.citedDates.length}/${cont.observableDates.length} (${esc(cont.observableDates.join(", "))})</li>`,
    );
  }
  sections.push("</ul>");

  sections.push(`<h2>${esc(L.perChannel)}</h2>`);
  sections.push(
    `<table><thead><tr><th>${esc(L.channel)}</th><th>${esc(L.measured)}</th><th>${esc(L.citationRate)}</th><th>${esc(L.inlineRate)}</th><th>${esc(L.mentionRate)}</th></tr></thead><tbody>`,
  );
  for (const ch of model.channels) {
    sections.push(
      `<tr><td>${esc(ch.channel)} (${esc(ch.date)})</td><td>${frac(ch.measuredQuestions, ch.questionsTotal)}</td><td>${pct(ch.citationRate)} (${frac(ch.citedQuestions, ch.measuredQuestions)})</td><td>${pct(ch.inlineRate)} (${frac(ch.inlineQuestions, ch.measuredQuestions)})</td><td>${pct(ch.mentionRate)} (${frac(ch.mentionedQuestions, ch.mentionDenominator)})</td></tr>`,
    );
  }
  sections.push("</tbody></table>");

  for (const ch of model.channels) {
    sections.push(`<h3>${esc(ch.channel)} (${esc(ch.date)})</h3>`);
    if (ch.competitorShare.length > 0) {
      sections.push(`<h4>${esc(L.competitorShare)}</h4>`);
      sections.push(
        `<table><thead><tr><th>${esc(L.domain)}</th><th>${esc(L.slots)}</th><th>${esc(L.share)}</th><th></th></tr></thead><tbody>`,
      );
      for (const s of ch.competitorShare) {
        sections.push(
          `<tr${s.isBrand ? ' class="brand"' : ""}><td>${esc(s.label)}</td><td>${s.slots}</td><td>${pct(s.share)}</td><td>${bar(s.share, s.isBrand)}</td></tr>`,
        );
      }
      sections.push("</tbody></table>");
    }
    if (ch.citedPages.length > 0) {
      sections.push(`<h4>${esc(L.citedPages)}</h4>`);
      sections.push(
        `<table><thead><tr><th>${esc(L.page)}</th><th>${esc(L.citations)}</th><th>${esc(L.inline)}</th><th>${esc(L.bestPosition)}</th></tr></thead><tbody>`,
      );
      for (const p of ch.citedPages) {
        sections.push(
          `<tr><td>${esc(p.url)}</td><td>${p.citations}</td><td>${p.inlineCitations}</td><td>${p.bestPosition}</td></tr>`,
        );
      }
      sections.push("</tbody></table>");
    }
    if (ch.competitorOnlyQuestions.length > 0) {
      sections.push(`<h4>${esc(L.competitorOnly)}</h4><ul>`);
      for (const q of ch.competitorOnlyQuestions) {
        sections.push(
          `<li>${esc(questionText(model.questions, q.questionId))} — ${esc(q.competitors.join(", "))}</li>`,
        );
      }
      sections.push("</ul>");
    }
    if (ch.unmeasured.length > 0) {
      sections.push(`<h4>${esc(L.unmeasured)}</h4>`);
      sections.push(
        `<table><thead><tr><th>${esc(L.question)}</th><th>${esc(L.reason)}</th></tr></thead><tbody>`,
      );
      for (const u of ch.unmeasured) {
        sections.push(
          `<tr><td>${esc(questionText(model.questions, u.questionId))}</td><td>${esc(u.status)}${u.reason ? ": " + esc(u.reason) : ""}</td></tr>`,
        );
      }
      sections.push("</tbody></table>");
    }
  }

  if (cont.perPage.length > 0) {
    sections.push(`<h2>${esc(L.continuity)}</h2>`);
    sections.push(
      `<table><thead><tr><th>${esc(L.page)}</th><th>${esc(L.citedDays)}</th><th>${esc(L.observableDays)}</th></tr></thead><tbody>`,
    );
    for (const p of cont.perPage) {
      sections.push(
        `<tr><td>${esc(p.key)}</td><td>${p.citedDates.length}/${p.observableDates.length}</td><td>${esc(p.observableDates.join(", "))}</td></tr>`,
      );
    }
    sections.push("</tbody></table>");
  }

  if (model.siteCheck && model.siteCheck.issues.length > 0) {
    sections.push(`<h2>${esc(L.siteCheck)}</h2><ul>`);
    for (const issue of model.siteCheck.issues) {
      sections.push(
        `<li><strong>[${esc(issue.severity)}] ${esc(issue.title)}</strong> — ${esc(issue.detail)} (${esc(issue.evidence)})</li>`,
      );
    }
    sections.push("</ul>");
  }
  if (model.fixPlan && model.fixPlan.actions.length > 0) {
    sections.push(`<h2>${esc(L.fixes)}</h2><ol>`);
    for (const action of model.fixPlan.actions) {
      sections.push(
        `<li><strong>${esc(action.title)}</strong> — ${esc(action.detail)}${action.draftFile ? ` Draft: <code>${esc(action.draftFile)}</code>.` : ""}</li>`,
      );
    }
    sections.push("</ol>");
  }

  sections.push(`<h2>${esc(L.methodology)}</h2>`);
  sections.push(`<p>${esc(L.scopeNote)}</p>`);
  sections.push(
    `<p>Questions: ${model.questions.length}. Asked verbatim, fresh conversation per question, no links or hints. Inline citation = the answer text itself points at the source; source-list-only appearances are counted separately with their position. Mention (brand name in answer text) is reported separately from citation.</p>`,
  );

  return `<!DOCTYPE html>
<html lang="${model.locale.startsWith("zh") ? "zh-CN" : "en"}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(L.title)} — ${esc(model.brand)}</title>
<style>
  body { font-family: -apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif; margin: 2rem auto; max-width: 880px; padding: 0 1rem; color: #1a1a1a; line-height: 1.55; }
  h1 { font-size: 1.5rem; border-bottom: 3px solid #ffd21f; padding-bottom: .4rem; }
  h2 { font-size: 1.15rem; margin-top: 2rem; }
  h3 { font-size: 1rem; margin-top: 1.4rem; color: #444; }
  h4 { font-size: .95rem; margin: 1rem 0 .4rem; }
  table { border-collapse: collapse; width: 100%; margin: .5rem 0 1rem; font-size: .9rem; }
  th, td { border: 1px solid #ddd; padding: .35rem .5rem; text-align: left; vertical-align: top; }
  th { background: #f7f5ec; }
  tr.brand td { background: #fff8d6; font-weight: 600; }
  .bar { display: inline-block; width: 120px; height: 10px; background: #eee; vertical-align: middle; }
  .bar .fill { display: block; height: 100%; }
  .meta { color: #666; font-size: .85rem; }
  code { background: #f2f2f2; padding: 0 .3rem; }
</style>
</head>
<body>
<h1>${esc(L.title)} — ${esc(model.brand)}</h1>
<p class="meta">${esc(model.roundDates.join(", "))} · ${esc(L.generatedBy)} · ${esc(model.generatedAt.slice(0, 10))}</p>
${sections.join("\n")}
</body>
</html>
`;
}
