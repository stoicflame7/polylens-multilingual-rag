import type { CSSProperties } from "react";
import results from "@/eval/results.json";
import { Aether } from "./Aether";

type Overall = { questions: number; hitAt3: number; answerCorrect: number; medianLatencyMs: number };
const overall = (results as unknown as { overall: Overall }).overall;

const chip: CSSProperties = {
  padding: "10px 16px",
  borderRadius: 999,
  background: "rgba(255,255,255,0.06)",
  border: "1px solid rgba(255,255,255,0.14)",
  backdropFilter: "blur(10px)",
  fontSize: 14,
};

const button: CSSProperties = {
  padding: "13px 24px",
  borderRadius: 999,
  fontSize: 15,
  fontWeight: 500,
  textDecoration: "none",
};

export const Hero = () => (
  <section style={{ position: "relative", minHeight: "92svh", overflow: "hidden", background: "#000", display: "grid", placeItems: "center" }}>
    <Aether />
    <div style={{ position: "absolute", inset: 0, background: "radial-gradient(ellipse at center, rgba(0,0,0,0.55) 0%, rgba(0,0,0,0.15) 70%)" }} />
    <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 160, background: "linear-gradient(to bottom, transparent, #000)" }} />

    <div style={{ position: "relative", maxWidth: 860, padding: "80px 24px", textAlign: "center", display: "grid", gap: 24, justifyItems: "center" }}>
      <span style={{ ...chip, fontSize: 13, opacity: 0.9 }}>Multilingual RAG · Spanish and French in, English out</span>
      <h1 style={{ margin: 0, fontSize: "clamp(38px, 6.5vw, 76px)", lineHeight: 1.05, fontWeight: 600, letterSpacing: "-0.03em" }}>
        Ask Spanish and French sources. Get answers in English.
      </h1>
      <p style={{ margin: 0, maxWidth: 620, fontSize: 18, lineHeight: 1.6, opacity: 0.78 }}>
        Add YouTube videos, PDFs and images. PolyLens finds the exact timestamp or page, answers in English, and
        checks every claim against the source before it shows you.
      </p>

      <div style={{ display: "flex", gap: 12, flexWrap: "wrap", justifyContent: "center" }}>
        <a href="#app" style={{ ...button, background: "#fff", color: "#000" }}>
          Try it
        </a>
        <a href="/quality" style={{ ...button, border: "1px solid rgba(255,255,255,0.3)", color: "#fff" }}>
          See the quality dashboard
        </a>
      </div>

      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", justifyContent: "center", marginTop: 8 }}>
        <span style={chip}>{overall.questions} benchmark questions</span>
        <span style={chip}>{overall.hitAt3}% right source in top 3</span>
        <span style={chip}>{overall.answerCorrect}% answers judged correct</span>
        <span style={chip}>{(overall.medianLatencyMs / 1000).toFixed(1)} s median answer</span>
      </div>
    </div>
  </section>
);