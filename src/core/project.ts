/**
 * Project storage: everything lives in `<projectDir>/.citewatch/` as JSON
 * so it is git-friendly, diffable and auditable. Raw API responses are
 * archived next to each round so detection can be replayed later.
 * API keys are never written here — runners read them from the environment.
 */
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import type { ProjectConfig, QuestionSet, Round } from "./types.js";

export const PROJECT_DIR_NAME = ".citewatch";

export function projectPaths(projectDir: string) {
  const root = path.join(projectDir, PROJECT_DIR_NAME);
  return {
    root,
    config: path.join(root, "config.json"),
    questions: path.join(root, "questions.json"),
    roundsDir: path.join(root, "rounds"),
    reportsDir: path.join(root, "reports"),
    fixesDir: path.join(root, "fixes"),
  };
}

async function writeJson(file: string, data: unknown): Promise<void> {
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, JSON.stringify(data, null, 2) + "\n", "utf8");
}

async function readJson<T>(file: string): Promise<T> {
  return JSON.parse(await readFile(file, "utf8")) as T;
}

export async function initProject(
  projectDir: string,
  config: Omit<ProjectConfig, "createdAt">,
): Promise<ProjectConfig> {
  const paths = projectPaths(projectDir);
  const full: ProjectConfig = { ...config, createdAt: new Date().toISOString() };
  await writeJson(paths.config, full);
  if (!existsSync(paths.questions)) {
    await writeJson(paths.questions, { questions: [], updatedAt: new Date().toISOString() });
  }
  await mkdir(paths.roundsDir, { recursive: true });
  return full;
}

export async function loadConfig(projectDir: string): Promise<ProjectConfig> {
  const paths = projectPaths(projectDir);
  if (!existsSync(paths.config)) {
    throw new Error(
      `No citewatch project at ${projectDir}. Run \`citewatch init\` (or geo_init_project) first.`,
    );
  }
  return readJson<ProjectConfig>(paths.config);
}

export async function loadQuestions(projectDir: string): Promise<QuestionSet> {
  const paths = projectPaths(projectDir);
  if (!existsSync(paths.questions)) return { questions: [], updatedAt: "" };
  return readJson<QuestionSet>(paths.questions);
}

export async function saveQuestions(projectDir: string, set: QuestionSet): Promise<void> {
  await writeJson(projectPaths(projectDir).questions, set);
}

export function makeRoundId(date: string, channel: string, existing: string[]): string {
  const base = `${date}-${channel.replace(/[^a-z0-9]+/gi, "-").replace(/^-+|-+$/g, "")}`;
  if (!existing.includes(base)) return base;
  let n = 2;
  while (existing.includes(`${base}-${n}`)) n += 1;
  return `${base}-${n}`;
}

export async function saveRound(
  projectDir: string,
  round: Round,
  rawResponses?: Record<string, unknown>,
): Promise<string> {
  const paths = projectPaths(projectDir);
  const file = path.join(paths.roundsDir, `${round.id}.json`);
  await writeJson(file, round);
  if (rawResponses) {
    await writeJson(path.join(paths.roundsDir, `${round.id}.raw.json`), rawResponses);
  }
  return file;
}

export async function listRoundIds(projectDir: string): Promise<string[]> {
  const paths = projectPaths(projectDir);
  if (!existsSync(paths.roundsDir)) return [];
  const files = await readdir(paths.roundsDir);
  return files
    .filter((f) => f.endsWith(".json") && !f.endsWith(".raw.json"))
    .map((f) => f.replace(/\.json$/, ""))
    .sort();
}

export async function loadRound(projectDir: string, roundId: string): Promise<Round> {
  const file = path.join(projectPaths(projectDir).roundsDir, `${roundId}.json`);
  if (!existsSync(file)) throw new Error(`Round not found: ${roundId}`);
  return readJson<Round>(file);
}

export async function loadAllRounds(projectDir: string): Promise<Round[]> {
  const ids = await listRoundIds(projectDir);
  const rounds: Round[] = [];
  for (const id of ids) rounds.push(await loadRound(projectDir, id));
  return rounds.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
}

export async function saveReport(
  projectDir: string,
  name: string,
  content: string,
): Promise<string> {
  const paths = projectPaths(projectDir);
  const file = path.join(paths.reportsDir, name);
  await mkdir(paths.reportsDir, { recursive: true });
  await writeFile(file, content, "utf8");
  return file;
}

export async function saveFixFile(
  projectDir: string,
  name: string,
  content: string,
): Promise<string> {
  const paths = projectPaths(projectDir);
  const file = path.join(paths.fixesDir, name);
  await mkdir(paths.fixesDir, { recursive: true });
  await writeFile(file, content, "utf8");
  return file;
}
