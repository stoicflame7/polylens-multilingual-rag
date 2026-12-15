import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { sql } from "../lib/db";
import { runPipeline } from "../lib/pipeline";
import { generateWithRetry, resetUsage, usage } from "../lib/retry";
import type { Hit } from "../lib/rag";

type Question = {
  id: string;
  lang: "en" | "es" | "fr";
  question: string;
  expectedAnswer: string;
  kind: "video" | "pdf" | "image";
  ref: Record<string, string | number>;
  title: string;
};

type Row = {
  id: string;
  lang: string;
  kind: string;
  question: string;
  expectedAnswer: string;
  answer: string;
  rank: number | null; // position of the right source in the first search (1 = top), null = not found
  citedCorrect: boolean;
  correct: boolean;
  verified: boolean;
  attempts: number;
  latencyMs: number;
  inputTokens: number;
  outputTokens: number;
};

const MODEL = process.env.GEMINI_MODEL ?? "gemini-2.5-flash";
const OUT = "eval/results.json";
const LIMIT = Number(process.env.LIMIT ?? 0);

const isExpected = (h: Hit, q: Question): boolean => {
  if (h.kind !== q.kind) return false;
  if (h.kind === "video") return h.videoId === q.ref.videoId && h.label === q.ref.label;
  if (h.kind === "pdf") return h.documentId === q.ref.documentId && h.page === q.ref.page;
  return h.imageId === q.ref.imageId;
};

/** Asks the model whether the system's answer says the same thing as the expected answer. */
const judge = async (q: Question, answer: string): Promise<boolean> => {
  const res = await generateWithRetry({
    model: MODEL,
    contents: `You are grading an answer from a question-answering system.
Question: ${q.question}
Expected answer: ${q.expectedAnswer}
System answer: ${answer}

The system answer is correct if it states the same key fact as the expected answer. Extra detail is fine.
Wording and language of the question do not matter. If it says the information is not available, it is wrong.
Reply with JSON only: {"correct": true} or {"correct": false}`,
    config: { responseMimeType: "application/json", temperature: 0 },
  });
  return /"correct"\s*:\s*true/i.test(res.text ?? "");
};

const percent = (rows: Row[], test: (r: Row) => boolean) =>
  rows.length ? Math.round((1000 * rows.filter(test).length) / rows.length) / 10 : 0;

const median = (xs: number[]) => {
  if (xs.length === 0) return 0;
  const sorted = [...xs].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
};

const average = (xs: number[]) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : 0);

const summarise = (rows: Row[]) => ({
  questions: rows.length,
  hitAt1: percent(rows, (r) => r.rank !== null && r.rank <= 1),
  hitAt3: percent(rows, (r) => r.rank !== null && r.rank <= 3),
  hitAt5: percent(rows, (r) => r.rank !== null && r.rank <= 5),
  citationAccuracy: percent(rows, (r) => r.citedCorrect),
  answerCorrect: percent(rows, (r) => r.correct),
  verifiedRate: percent(rows, (r) => r.verified),
  medianLatencyMs: median(rows.map((r) => r.latencyMs)),
  avgInputTokens: average(rows.map((r) => r.inputTokens)),
  avgOutputTokens: average(rows.map((r) => r.outputTokens)),
});

const groupBy = (rows: Row[], key: "lang" | "kind") =>
  Object.fromEntries([...new Set(rows.map((r) => r[key]))].map((k) => [k, summarise(rows.filter((r) => r[key] === k))]));

const save = (rows: Row[]) =>
  writeFileSync(
    OUT,
    JSON.stringify(
      { model: MODEL, updatedAt: new Date().toISOString(), overall: summarise(rows), byLanguage: groupBy(rows, "lang"), byKind: groupBy(rows, "kind"), rows },
      null,
      2,
    ),
  );

const main = async () => {
  const all: Question[] = JSON.parse(readFileSync("eval/questions.json", "utf8"));
  const questions = LIMIT ? all.slice(0, LIMIT) : all;

  // Resume: keep rows from an earlier run so a crash never loses finished questions.
  const rows: Row[] = existsSync(OUT) ? JSON.parse(readFileSync(OUT, "utf8")).rows : [];
  const done = new Set(rows.map((r) => r.id));
  console.log(`${questions.length} questions, ${done.size} already done`);

  for (const q of questions) {
    if (done.has(q.id)) continue;
    try {
      resetUsage();
      const started = Date.now();
      const r = await runPipeline(q.question);
      const latencyMs = Date.now() - started;
      const inputTokens = usage.inputTokens;
      const outputTokens = usage.outputTokens;

      const index = r.firstHits.findIndex((h) => isExpected(h, q));
      const row: Row = {
        id: q.id,
        lang: q.lang,
        kind: q.kind,
        question: q.question,
        expectedAnswer: q.expectedAnswer,
        answer: r.answer,
        rank: index === -1 ? null : index + 1,
        citedCorrect: r.citedHits.some((h) => isExpected(h, q)),
        correct: await judge(q, r.answer),
        verified: r.verified,
        attempts: r.attempts.length,
        latencyMs,
        inputTokens,
        outputTokens,
      };
      rows.push(row);
      save(rows);
      console.log(`${q.id} ${q.lang} ${q.kind} rank=${row.rank} cited=${row.citedCorrect} correct=${row.correct} verified=${row.verified} ${(latencyMs / 1000).toFixed(1)}s`);
    } catch (e) {
      console.log(`${q.id} FAILED: ${e instanceof Error ? e.message.slice(0, 120) : e}`);
    }
  }

  console.log("\nOVERALL", summarise(rows));
  console.log("BY LANGUAGE", groupBy(rows, "lang"));
  await sql.end();
};

main().catch((e) => {
  console.error(e);
  process.exit(1);
});