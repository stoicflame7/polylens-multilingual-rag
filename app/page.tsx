"use client";

import { useRef, useState } from "react";
import type { TimedSummary, Segment } from "@/lib/schema";
import { Hero } from "@/components/Hero";
type Result = TimedSummary & { id: string };
type Citation =
  | { kind: "video"; videoId: string; title: string; label: string; startSeconds: number }
  | { kind: "pdf"; documentId: number; title: string; label: string; page: number }
  | { kind: "image"; imageId: number; title: string; label: string };
type Answer = { answer: string; citations: Citation[]; verified?: boolean; unsupportedClaims?: string[]; attempts?: unknown[] };

const Check = ({ a }: { a: Answer }) =>
  a.verified === undefined ? null : a.verified ? (
    <p className="verified">✓ Checked against the sources{a.attempts && a.attempts.length > 1 ? ` (${a.attempts.length} checks)` : ""}</p>
  ) : (
    <div className="unverified">
      <p>⚠ Some claims could not be verified:</p>
      <ul>
        {a.unsupportedClaims?.map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ul>
    </div>
  );
type PdfSaved = { title: string; filename: string; pages: unknown[] };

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

const errorText = (err: unknown) => (err instanceof Error ? err.message : "Request failed");

const Page = () => {
  // 1. Video
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const playerRef = useRef<HTMLIFrameElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [localUrl, setLocalUrl] = useState<string | null>(null);

  // Ask about the current video
  const [question, setQuestion] = useState("");
  const [asking, setAsking] = useState(false);
  const [askError, setAskError] = useState("");
  const [answer, setAnswer] = useState<Answer | null>(null);

  // 2. PDF
  const [uploading, setUploading] = useState(false);
  const [pdfError, setPdfError] = useState("");
  const [pdfSaved, setPdfSaved] = useState<PdfSaved | null>(null);

  // 3. Ask everything
  const [gQuestion, setGQuestion] = useState("");
  const [gAsking, setGAsking] = useState(false);
  const [gError, setGError] = useState("");
  const [gAnswer, setGAnswer] = useState<Answer | null>(null);
  const [jump, setJump] = useState<{ videoId: string; start: number; n: number } | null>(null);

  const seek = (seconds: number) => {
    if (localUrl && videoRef.current) {
      videoRef.current.currentTime = Math.max(0, seconds - LEAD_IN);
      void videoRef.current.play();
      return;
    }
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
    setLocalUrl(null);
    try {
      setResult(await post<Result>("/api/summarize", { url }));
    } catch (err) {
      setError(errorText(err));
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
      setAskError(errorText(err));
    } finally {
      setAsking(false);
    }
  };

  const uploadPdf = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setPdfError("");
    setPdfSaved(null);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/upload-pdf", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Upload failed");
      setPdfSaved(data);
    } catch (err) {
      setPdfError(errorText(err));
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const [imgUploading, setImgUploading] = useState(false);
  const [imgError, setImgError] = useState("");
  const [imgSaved, setImgSaved] = useState<{ imageId: number; title: string; filename: string } | null>(null);

  const uploadImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImgUploading(true);
    setImgError("");
    setImgSaved(null);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/upload-image", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Upload failed");
      setImgSaved(data);
    } catch (err) {
      setImgError(errorText(err));
    } finally {
      setImgUploading(false);
      e.target.value = "";
    }
  };

  const uploadVideo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLoading(true);
    setError("");
    setResult(null);
    setAnswer(null);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/upload-video", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Upload failed");
      setLocalUrl(URL.createObjectURL(file));
      setResult(data);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setLoading(false);
      e.target.value = "";
    }
  };

  const askAll = async (e: React.FormEvent) => {
    e.preventDefault();
    setGAsking(true);
    setGError("");
    setGAnswer(null);
    setJump(null);
    try {
      setGAnswer(await post<Answer>("/api/ask", { question: gQuestion }));
    } catch (err) {
      setGError(errorText(err));
    } finally {
      setGAsking(false);
    }
  };

    return (
    <>
      <Hero />
      <main id="app">
      <p className="sub">Add a YouTube link, PDF or image, then ask questions. Answers come with a timestamp or page.</p>
      <section className="card"><h3>Add a video</h3>
      <form onSubmit={analyse}>
        <input
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://www.youtube.com/watch?v=..."
          aria-label="YouTube link"
        />
        <button disabled={loading || !url.trim()}>{loading ? "Watching the video…" : "Explain it"}</button>
      </form>
      <label className="file" style={{ marginTop: 12 }}>
        <input type="file" accept="video/mp4,video/webm,video/quicktime" onChange={uploadVideo} disabled={loading} />
        <span>{loading ? "Working…" : "Or upload a video (MP4, WebM or MOV, up to 50 MB)"}</span>
      </label>
      {error && <p className="err">{error}</p>}

      {result && (
        <div className="grid">
          <div>
            <div className="player">
              {localUrl ? (
                <video ref={videoRef} src={localUrl} controls />
              ) : (
                <iframe
                  ref={playerRef}
                  src={`https://www.youtube.com/embed/${result.id}?enablejsapi=1`}
                  allow="autoplay; encrypted-media"
                  allowFullScreen
                  referrerPolicy="strict-origin-when-cross-origin"
                  title="Video"
                />
              )}
            </div>

            <form onSubmit={ask} className="askform">
              <input
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Ask about this video in English…"
                aria-label="Question about this video"
              />
              <button disabled={asking || question.trim().length < 3}>{asking ? "Thinking…" : "Ask"}</button>
            </form>
            {askError && <p className="err">{askError}</p>}
            {answer && (
              <div className="box answer">
                <p>{answer.answer}</p>
                <Check a={answer} />
                <div className="cites">
                  {answer.citations.map((c) =>
                    c.kind === "video" ? (
                      <button key={c.label} type="button" className="ts" onClick={() => seek(c.startSeconds)}>
                        ▶ {c.label}
                      </button>
                    ) : null,
                  )}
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

      </section><section className="card"><h3>Add a PDF</h3>
      <label className="file">
        <input type="file" accept="application/pdf" onChange={uploadPdf} disabled={uploading} />
        <span>{uploading ? "Reading the PDF…" : "Choose a PDF (up to 10 MB, about 10 pages)"}</span>
      </label>
      {pdfError && <p className="err">{pdfError}</p>}
      {pdfSaved && (
        <p className="ok">
          Saved “{pdfSaved.title}” ({pdfSaved.pages.length} pages) from {pdfSaved.filename}
        </p>
      )}

      </section><section className="card"><h3>Add an image</h3>
      <label className="file">
        <input type="file" accept="image/png,image/jpeg,image/webp" onChange={uploadImage} disabled={imgUploading} />
        <span>{imgUploading ? "Reading the image…" : "Choose an image (PNG, JPG or WebP, up to 5 MB)"}</span>
      </label>
      {imgError && <p className="err">{imgError}</p>}
      {imgSaved && (
        <p className="ok">
          Saved “{imgSaved.title}” from {imgSaved.filename}
        </p>
      )}

      </section><section className="card"><h3>Ask everything</h3>
      <form onSubmit={askAll}>
        <input
          value={gQuestion}
          onChange={(e) => setGQuestion(e.target.value)}
          placeholder="Ask across all saved videos and PDFs, in English…"
          aria-label="Question across everything"
        />
        <button disabled={gAsking || gQuestion.trim().length < 3}>{gAsking ? "Searching…" : "Ask"}</button>
      </form>
      {gError && <p className="err">{gError}</p>}
      {gAnswer && (
        <div className="box answer">
          <p>{gAnswer.answer}</p>
          <Check a={gAnswer} />
          <div className="cites">
            {gAnswer.citations.map((c) =>
              c.kind === "video" && c.videoId.startsWith("up_") ? (
                <span key={`${c.videoId}-${c.label}`} className="chip">
                  Uploaded video: {c.title} · {c.label}
                </span>
              ) : c.kind === "video" ? (
                <button
                  key={`${c.videoId}-${c.label}`}
                  type="button"
                  className="ts"
                  onClick={() =>
                    setJump((j) => ({ videoId: c.videoId, start: Math.max(0, c.startSeconds - LEAD_IN), n: (j?.n ?? 0) + 1 }))
                  }
                >
                  ▶ {c.title} · {c.label}
                </button>
              ) : c.kind === "pdf" ? (
                <span key={`${c.documentId}-${c.label}`} className="chip">
                  PDF: {c.title} · {c.label}
                </span>
              ) : (
                <a key={`img-${c.imageId}`} href={`/api/image/${c.imageId}`} target="_blank" rel="noreferrer" className="thumb">
                  <img src={`/api/image/${c.imageId}`} alt={c.title} />
                  <span>{c.title}</span>
                </a>
              ),
            )}
          </div>
          {jump && (
            <div className="player jump">
              <iframe
                key={`${jump.videoId}-${jump.start}-${jump.n}`}
                src={`https://www.youtube.com/embed/${jump.videoId}?start=${jump.start}&autoplay=1`}
                allow="autoplay; encrypted-media"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
                title="Cited video"
              />
            </div>
          )}
        </div>
      )}
                 </section>
      </main>
    </>
  );
};

export default Page;