import { z } from "zod";
import { sql } from "./db";
import { embedQuery, toVector } from "./embed";
import { generateWithRetry } from "./retry";

const TOP_K = 6;

export type Hit =
  | { kind: "video"; videoId: string; title: string; label: string; startSeconds: number; text: string; score: number }
  | { kind: "pdf"; documentId: number; title: string; label: string; page: number; text: string; score: number }
  | { kind: "image"; imageId: number; title: string; label: string; text: string; score: number };

type VideoRow = { video_id: string; title: string; time_label: string; start_seconds: number; english: string; detail: string; speech: string; on_screen: string; score: number };
type PdfRow = { document_id: number; title: string; page_number: number; english: string; score: number };
type ImageRow = { id: number; title: string; text_english: string; text_original: string; description: string; score: number };

/** Finds the closest saved segments, pages and images. A videoId limits the search to that video. */
export const retrieve = async (query: string, videoId?: string): Promise<Hit[]> => {
  const vector = toVector(await embedQuery(query));

  const videoRows = await sql<VideoRow[]>`
    select s.video_id, v.title, s.time_label, s.start_seconds, s.english, s.detail, s.speech, s.on_screen,
           1 - (s.embedding <=> ${vector}::vector) as score
    from segments s join videos v on v.id = s.video_id
    where ${videoId ?? null}::text is null or s.video_id = ${videoId ?? null}
    order by s.embedding <=> ${vector}::vector
    limit ${TOP_K}`;

  const pdfRows = videoId
    ? []
    : await sql<PdfRow[]>`
        select p.document_id, d.title, p.page_number, p.english,
               1 - (p.embedding <=> ${vector}::vector) as score
        from pages p join documents d on d.id = p.document_id
        order by p.embedding <=> ${vector}::vector
        limit ${TOP_K}`;

  const imageRows = videoId
    ? []
    : await sql<ImageRow[]>`
        select id, title, text_english, text_original, description,
               1 - (embedding <=> ${vector}::vector) as score
        from images
        order by embedding <=> ${vector}::vector
        limit ${TOP_K}`;

  const hits: Hit[] = [
    ...videoRows.map((r): Hit => ({
      kind: "video", videoId: r.video_id, title: r.title, label: r.time_label, startSeconds: r.start_seconds,
      text: `${r.english}\n${r.detail}\nSpoken: ${r.speech}\nOn screen: ${r.on_screen}`, score: r.score,
    })),
    ...pdfRows.map((r): Hit => ({
      kind: "pdf", documentId: r.document_id, title: r.title, label: `page ${r.page_number}`, page: r.page_number,
      text: r.english, score: r.score,
    })),
    ...imageRows.map((r): Hit => ({
      kind: "image", imageId: r.id, title: r.title, label: "image",
      text: `${r.description}\nText: ${r.text_english}\nOriginal: ${r.text_original}`, score: r.score,
    })),
  ];
  return hits.sort((a, b) => b.score - a.score).slice(0, TOP_K * 2);
};

const sourceKey = (h: Hit) =>
  h.kind === "video" ? `v:${h.videoId}:${h.label}` : h.kind === "pdf" ? `p:${h.documentId}:${h.page}` : `i:${h.imageId}`;

/** Appends new hits after the existing ones, so source IDs (S1, S2, ...) never change. */
export const mergeHits = (existing: Hit[], extra: Hit[]): Hit[] => {
  const seen = new Set(existing.map(sourceKey));
  return [...existing, ...extra.filter((h) => !seen.has(sourceKey(h)))];
};

const kindName = (h: Hit) => (h.kind === "video" ? "Video" : h.kind === "pdf" ? "PDF" : "Image");

export const describeSources = (hits: Hit[]): string =>
  hits.map((h, i) => `[S${i + 1}] ${kindName(h)}: ${h.title} (${h.label})\n${h.text}`).join("\n\n");

const answerSchema = z.object({ answer: z.string(), cited: z.array(z.string()) });

export const answerFrom = async (question: string, hits: Hit[]) => {
  const res = await generateWithRetry({
    model: process.env.GEMINI_MODEL ?? "gemini-2.5-flash",
    contents: `Answer the question in English using ONLY the sources below.
If a source only covers the topic without giving the detail, say what it covers and cite it.
Say the answer is not in the sources only if none is relevant.
Do not mention source IDs such as S1 in the answer text; list them only in "cited".
Return JSON: {"answer": string, "cited": ["S1", ...]} where "cited" lists only the source IDs you actually used.

Question: ${question}

Sources:
${describeSources(hits)}`,
    config: { responseMimeType: "application/json", temperature: 0.2 },
  });
  return answerSchema.parse(JSON.parse(res.text ?? "{}"));
};