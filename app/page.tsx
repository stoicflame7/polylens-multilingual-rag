"use client";

import { useRef, useState } from "react";
import type { VideoSummary, Segment } from "@/lib/schema";

type Result = VideoSummary & { id: string; segments: Segment[] };
type Citation = { time_label: string; start_seconds: number; english: string };
type Answer = { answer: string; citations: Citation[] };

// Model timestamps can be a few seconds off, so start playback slightly early.
const LEAD_IN = 3;

const post = async <T,>(path: string, payload: unknown): Promise<T> => {
  const res = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Request failed");
  return data;
};

const Page = () => {
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const playerRef = useRef<HTMLIFrameElement>(null);

  const [question, setQuestion] = useState("");
  const [asking, setAsking] = useState(false);
  const [askError, setAskError] = useState("");
  const [answer, setAnswer] = useState<Answer | null>(null);

  const seek = (seconds: number) => {
    const win = playerRef.current?.contentWindow;
    if (!win) return;
    const send = (func: string, args: unknown[] = []) =>
      win.postMessage(JSON.stringify({ event: "command", func, args }), "*");
    send("seekTo", [Math.max(0, seconds - LEAD_IN), true]);
    send("playVideo");
  };

  const analyse = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    setResult(null);
    setAnswer(null);
    try {
      setResult(await post<Result>("/api/summarize", { url }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed");
    } finally {
      setLoading(false);
    }
  };

  const ask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!result) return;
    setAsking(true);
    setAskError("");
    setAnswer(null);
    try {
      setAnswer(await post<Answer>("/api/ask", { question, videoId: result.id }));
    } catch (err) {
      setAskError(err instanceof Error ? err.message : "Request failed");
    } finally {
      setAsking(false);
    }
  };

  return (
    <main>
      <h1>
        Ask any Spanish or French video <em>in plain English.</em>
      </h1>
      <p className="sub">Paste a public YouTube link to get an English summary with clickable timestamps.</p>

      <form onSubmit={analyse}>
        <input
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://www.youtube.com/watch?v=..."
          aria-label="YouTube link"
        />
        <button disabled={loading || !url.trim()}>{loading ? "Watching the video…" : "Explain it"}</button>
      </form>
      {error && <p className="err">{error}</p>}

      {result && (
        <div className="grid">
          <div>
            <div className="player">
              <iframe
                ref={playerRef}
                src={`https://www.youtube.com/embed/${result.id}?enablejsapi=1`}
                allow="autoplay; encrypted-media"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
                title="Video"
              />
            </div>

            <form onSubmit={ask} className="askform">
              <input
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Ask about this video in English…"
                aria-label="Question"
              />
              <button disabled={asking || question.trim().length < 3}>{asking ? "Thinking…" : "Ask"}</button>
            </form>
            {askError && <p className="err">{askError}</p>}
            {answer && (
              <div className="box answer">
                <p>{answer.answer}</p>
                <div className="cites">
                  {answer.citations.map((c) => (
                    <button key={c.time_label} type="button" className="ts" onClick={() => seek(c.start_seconds)}>
                      ▶ {c.time_label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="box">
            <span className="lang">{result.sourceLanguage} → English</span>
            <h2>{result.title}</h2>
            <p>{result.summary}</p>
            <div className="segs">
              {result.segments.map((s) => (
                <div className="seg" key={s.time + s.english}>
                  <button type="button" className="ts" onClick={() => seek(s.start)}>
                    {s.time}
                  </button>
                  <div>
                    <div>{s.english}</div>
                    {s.speech && <p className="orig">“{s.speech}”</p>}
                    {s.onScreen && <p className="orig">On screen: {s.onScreen}</p>}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </main>
  );
};

export default Page;
