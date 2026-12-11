"use client";

import { useState } from "react";
import type { VideoSummary, Segment } from "@/lib/schema";

type Result = VideoSummary & { id: string; segments: Segment[] };

// Model timestamps can be a few seconds off, so start playback slightly early.
const LEAD_IN = 3;

const Page = () => {
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [start, setStart] = useState(0);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    setResult(null);
    try {
      const res = await fetch("/api/summarize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Request failed");
      setResult(data);
      setStart(0);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main>
      <h1>
        Ask any Spanish or French video <em>in plain English.</em>
      </h1>
      <p className="sub">Paste a public YouTube link to get an English summary with clickable timestamps.</p>

      <form onSubmit={submit}>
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
          <div className="player">
            <iframe
              key={`${result.id}-${start}`}
              src={`https://www.youtube.com/embed/${result.id}?start=${start}&autoplay=${start ? 1 : 0}`}
              allow="autoplay; encrypted-media"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
              title="Video"
            />
          </div>
          <div className="box">
            <span className="lang">{result.sourceLanguage} → English</span>
            <h2>{result.title}</h2>
            <p>{result.summary}</p>
            <div className="segs">
              {result.segments.map((s) => (
                <div className="seg" key={s.time + s.english}>
                  <button type="button" className="ts" onClick={() => setStart(Math.max(0, s.start - LEAD_IN))}>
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
