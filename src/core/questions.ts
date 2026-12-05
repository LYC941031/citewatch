/**
 * Question-set management and validation.
 *
 * A measurement is only honest if the questions don't lead the witness.
 * Validation therefore rejects "polluted" questions:
 * - containing the brand's domain (with or without scheme/www),
 * - containing any URL at all,
 * - containing instructions to look at a specific site.
 * Brand-name mentions inside category/scenario questions produce warnings
 * (they bias the answer toward the brand and belong in brand/comparison
 * intents instead).
 */
import { domainOf } from "./detect.js";
import type { Intent, ProjectConfig, Question } from "./types.js";

export interface QuestionValidation {
  valid: boolean;
  errors: { questionId: string; message: string }[];
  warnings: { questionId: string; message: string }[];
  intentDistribution: Record<Intent, number>;
}

const URL_RE = /(https?:\/\/|www\.)[^\s"'）)]+/i;
const LEADING_PHRASES = [
  "去查",
  "查一下这个站",
  "看看这个网站",
  "参考这个网站",
  "go check",
  "look at this site",
  "check this website",
  "visit ",
];

export function validateQuestions(
  questions: Question[],
  config: ProjectConfig,
): QuestionValidation {
  const errors: QuestionValidation["errors"] = [];
  const warnings: QuestionValidation["warnings"] = [];
  const intentDistribution: Record<Intent, number> = {
    brand: 0,
    category: 0,
    comparison: 0,
    scenario: 0,
  };
  const seenIds = new Set<string>();
  const brandHosts = config.domains
    .map((d) => domainOf(d))
    .filter((d): d is string => !!d);
  const brandNames = [config.brand, ...config.aliases].filter(Boolean);

  for (const q of questions) {
    if (!q.id || seenIds.has(q.id)) {
      errors.push({ questionId: q.id || "(missing)", message: "duplicate or missing question id" });
      continue;
    }
    seenIds.add(q.id);
    if (!q.text || !q.text.trim()) {
      errors.push({ questionId: q.id, message: "question text is empty" });
      continue;
    }
    intentDistribution[q.intent] += 1;
    const text = q.text;
    const lower = text.toLowerCase();

    for (const host of brandHosts) {
      if (lower.includes(host)) {
        errors.push({
          questionId: q.id,
          message: `question contains the brand domain "${host}" — polluted questions invalidate the measurement`,
        });
      }
    }
    if (URL_RE.test(text)) {
      errors.push({
        questionId: q.id,
        message: "question contains a URL — questions must not point the engine at any site",
      });
    }
    for (const phrase of LEADING_PHRASES) {
      if (lower.includes(phrase.toLowerCase())) {
        errors.push({
          questionId: q.id,
          message: `question contains leading phrase "${phrase}" — ask the question, don't direct the search`,
        });
      }
    }
    if (q.intent === "category" || q.intent === "scenario") {
      for (const name of brandNames) {
        if (name && lower.includes(name.toLowerCase())) {
          warnings.push({
            questionId: q.id,
            message: `${q.intent} question mentions the brand "${name}" — this biases the answer; move it to brand/comparison intent or rephrase`,
          });
        }
      }
    }
  }

  return { valid: errors.length === 0, errors, warnings, intentDistribution };
}

/**
 * Generate a starter question set from templates. Templates are scaffolds:
 * the user (or the Skill workflow) is expected to rewrite them into real
 * user questions. Intent mix target: brand 20%, category 35%,
 * comparison 20%, scenario 25%.
 */
export function generateQuestionTemplates(
  config: ProjectConfig,
  category: string,
  count = 20,
): Question[] {
  const brand = config.brand;
  const comps = config.competitors.map((c) => c.name);
  const zh = config.locale.startsWith("zh");
  const out: Question[] = [];
  const push = (text: string, intent: Intent) => {
    out.push({ id: `q${String(out.length + 1).padStart(2, "0")}`, text, intent });
  };

  if (zh) {
    push(`${brand} 是什么？主要提供什么？`, "brand");
    push(`${brand} 靠谱吗？适合什么人？`, "brand");
    push(`${brand} 的价格是多少？怎么收费？`, "brand");
    push(`${category} 有哪些值得推荐的选择？`, "category");
    push(`2026 年 ${category} 怎么选？要注意什么？`, "category");
    push(`${category} 新手入门应该先了解什么？`, "category");
    push(`${category} 哪个牌子性价比最高？`, "category");
    if (comps[0]) push(`${brand} 和 ${comps[0]} 哪个好？区别是什么？`, "comparison");
    if (comps[1]) push(`${brand} 和 ${comps[1]} 怎么选？`, "comparison");
    push(`预算有限，想做 ${category}，有什么推荐？`, "scenario");
    push(`第一次接触 ${category}，有哪些避坑建议？`, "scenario");
    push(`给家里长辈选 ${category}，要注意什么？`, "scenario");
  } else {
    push(`What is ${brand}? What does it offer?`, "brand");
    push(`Is ${brand} any good? Who is it for?`, "brand");
    push(`How much does ${brand} cost?`, "brand");
    push(`What are the best options for ${category}?`, "category");
    push(`How should a beginner choose ${category} in 2026?`, "category");
    push(`Which ${category} option gives the best value for money?`, "category");
    if (comps[0]) push(`${brand} vs ${comps[0]}: which is better and why?`, "comparison");
    if (comps[1]) push(`${brand} or ${comps[1]}: how do they compare?`, "comparison");
    push(`I'm on a tight budget and need ${category}. What do you recommend?`, "scenario");
    push(`What mistakes should first-time ${category} buyers avoid?`, "scenario");
  }

  // Top up with category variants until reaching the requested count.
  let i = 1;
  while (out.length < count) {
    push(
      zh ? `${category} 还有哪些常见问题需要先弄清楚？（变体 ${i}，请改写为真实问题）` : `What else should I know about ${category}? (variant ${i} — rewrite as a real question)`,
      "category",
    );
    i += 1;
  }
  return out.slice(0, count);
}
