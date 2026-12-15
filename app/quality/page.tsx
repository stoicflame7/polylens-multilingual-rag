import type { CSSProperties } from "react";
import results from "@/eval/results.json";

type Stats = {
  questions: number;
  hitAt1: number;
  hitAt3: number;
  hitAt5: number;
  citationAccuracy: number;
  answerCorrect: number;
  verifiedRate: number;
  medianLatencyMs: number;
  avgInputTokens: number;
  avgOutputTokens: number;
};

type Row = {
  id: string;
  lang: string;
  kind: string;
  question: string;
  expectedAnswer: string;
  answer: string;
  rank: number | null;
  correct: boolean;
};

type Results = {
  model: string;
  updatedAt: string;
  overall: Stats;
  byLanguage: Record<string, Stats>;
  byKind: Record<string, Stats>;
  rows: Row[];
};

const data = results as unknown as Results;

// USD per 1M tokens, Gemini 3.5 Flash-Lite paid tier (ai.google.dev/pricing). Embeddings not included.
const PRICE_IN = 0.3;
const PRICE_OUT = 2.5;

const LANGUAGES: Record<string, string> = { en: "English", es: "Spanish", fr: "French" };

const card: CSSProperties = {
  background: "rgba(255,255,255,0.04)",
  border: "1px solid rgba(255,255,255,0.1)",
  borderRadius: 16,
  padding: 20,
};
const th: CSSProperties = { textAlign: "left", padding: "8px 10px", fontWeight: 500, opacity: 0.6, whiteSpace: "nowrap" };
const td: CSSProperties = { padding: "10px", borderTop: "1px solid rgba(255,255,255,0.08)", whiteSpace: "nowrap" };

const Metric = ({ label, value, note }: { label: string; value: string; note?: string }) => (
  <div style={card}>
    <div style={{ fontSize: 13, opacity: 0.65 }}>{label}</div>
    <div style={{ fontSize: 36, fontWeight: 600, color: "var(--acc, #8E9BFF)", margin: "6px 0" }}>{value}</div>
    {note && <div style={{ fontSize: 12, opacity: 0.55 }}>{note}</div>}
  </div>
);

const Group = ({ title, stats, names }: { title: string; stats: Record<string, Stats>; names?: Record<string, string> }) => (
  <div style={{ ...card, overflowX: "auto" }}>
    <h3 style={{ margin: "0 0 12px", fontSize: 16 }}>{title}</h3>
    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
      <thead>
        <tr>
          {["", "Questions", "Found at #1", "Found in top 3", "Answer correct", "Citation correct", "Verified", "Median time"].map((h) => (
            <th key={h} style={th}>
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {Object.entries(stats).map(([key, s]) => (
          <tr key={key}>
            <td style={td}>{names?.[key] ?? key}</td>
            <td style={td}>{s.questions}</td>
            <td style={td}>{s.hitAt1}%</td>
            <td style={td}>{s.hitAt3}%</td>
            <td style={td}>{s.answerCorrect}%</td>
            <td style={td}>{s.citationAccuracy}%</td>
            <td style={td}>{s.verifiedRate}%</td>
            <td style={td}>{(s.medianLatencyMs / 1000).toFixed(1)} s</td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

export const metadata = { title: "Quality dashboard | PolyLens" };

const Page = () => {
  const o = data.overall;
  const costPerQuestion = (o.avgInputTokens * PRICE_IN + o.avgOutputTokens * PRICE_OUT) / 1_000_000;
  const misses = data.rows.filter((r) => !r.correct).slice(0, 10);

  return (
    <main style={{ maxWidth: 1000, margin: "0 auto", padding: "40px 20px 80px", display: "grid", gap: 20 }}>
      <div>
        <a href="/" style={{ fontSize: 14, opacity: 0.7 }}>
          ← Back to PolyLens
        </a>
        <h1 style={{ margin: "12px 0 6px", fontSize: 32 }}>Quality dashboard</h1>
        <p style={{ margin: 0, opacity: 0.7, lineHeight: 1.5 }}>
          {o.questions} test questions in English, Spanish and French, run through the live pipeline with {data.model}.
          Every answer is in English.
        </p>
      </div>

      <div style={{ display: "grid", gap: 16, gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))" }}>
        <Metric label="Answer correct" value={`${o.answerCorrect}%`} note="Judged against the expected answer" />
        <Metric label="Right source cited" value={`${o.citationAccuracy}%`} note="The expected source is among the citations" />
        <Metric label="Source found in top 3" value={`${o.hitAt3}%`} note={`Top 1: ${o.hitAt1}%, top 5: ${o.hitAt5}%`} />
        <Metric label="Passed self-check" value={`${o.verifiedRate}%`} note="Every claim backed by a source" />
        <Metric label="Median response time" value={`${(o.medianLatencyMs / 1000).toFixed(1)} s`} note="Search, answer and fact-check" />
        <Metric
          label="Estimated cost"
          value={`$${(costPerQuestion * 1000).toFixed(2)}`}
          note={`Per 1,000 questions (${o.avgInputTokens} in, ${o.avgOutputTokens} out tokens each), paid-tier prices`}
        />
      </div>

      <Group title="By question language" stats={data.byLanguage} names={LANGUAGES} />
      <Group title="By source type" stats={data.byKind} />

      <div style={card}>
        <h3 style={{ margin: "0 0 12px", fontSize: 16 }}>Answers judged wrong ({data.rows.filter((r) => !r.correct).length})</h3>
        {misses.length === 0 && <p style={{ margin: 0, opacity: 0.7 }}>None in this run.</p>}
        {misses.map((r) => (
          <details key={r.id} style={{ padding: "8px 0", borderTop: "1px solid rgba(255,255,255,0.08)" }}>
            <summary style={{ cursor: "pointer" }}>
              [{r.lang}] {r.question}
            </summary>
            <p style={{ margin: "8px 0 4px", opacity: 0.7 }}>Expected: {r.expectedAnswer}</p>
            <p style={{ margin: 0, opacity: 0.7 }}>Got: {r.answer}</p>
          </details>
        ))}
      </div>

      <p style={{ margin: 0, fontSize: 13, opacity: 0.55, lineHeight: 1.6 }}>
        How this was measured: for each of {Math.round(o.questions / 3)} saved sources, Gemini wrote one question and its
        expected answer, in three languages. Correctness is judged by Gemini against that expected answer, so it is an
        automated estimate, not a human review. The cost covers chat-model tokens only, not embeddings. Last run:{" "}
        {new Date(data.updatedAt).toLocaleString("en-GB")}.
      </p>
    </main>
  );
};

export default Page;