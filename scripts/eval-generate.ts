import { mkdirSync, writeFileSync } from "node:fs";
import { z } from "zod";
import { sql } from "../lib/db";
import { generateWithRetry } from "../lib/retry";

type Source = { kind: "video" | "pdf" | "image"; ref: Record<string, string | number>; title: string; text: string };

const TARGET = 20;

const loadSources = async (): Promise<Source[]> => {
  const videos = await sql<{ video_id: string; time_label: string; title: string; english: string; detail: string; speech: string }[]>`
    select s.video_id, s.time_label, v.title, s.english, s.detail, s.speech
    from segments s join videos v on v.id = s.video_id order by s.video_id, s.start_seconds`;
  const pages = await sql<{ document_id: number; page_number: number; title: string; english: string }[]>`
    select p.document_id, p.page_number, d.title, p.english
    from pages p join documents d on d.id = p.document_id order by p.document_id, p.page_number`;
  const images = await sql<{ id: number; title: string; description: string; text_english: string }[]>`
    select id, title, description, text_english from images order by id`;

  const pdf: Source[] = pages.map((p) => ({
    kind: "pdf", ref: { documentId: p.document_id, page: p.page_number }, title: p.title, text: p.english,
  }));
  const image: Source[] = images.map((i) => ({
    kind: "image", ref: { imageId: i.id }, title: i.title, text: `${i.description}\n${i.text_english}`,
  }));
  const video: Source[] = videos.map((v) => ({
    kind: "video", ref: { videoId: v.video_id, label: v.time_label }, title: v.title,
    text: `${v.english}\n${v.detail}\nSpoken: ${v.speech}`,
  }));

  // Every PDF page and image, then the rest spread evenly over the video segments.
  const fixed = [...pdf, ...image].slice(0, 8);
  const room = Math.max(0, TARGET - fixed.length);
  const step = Math.max(1, Math.floor(video.length / Math.max(1, room)));
  const picked = video.filter((_, i) => i % step === 0).slice(0, room);
  return [...fixed, ...picked];
};

const generated = z.object({ en: z.string(), es: z.string(), fr: z.string(), expectedAnswer: z.string() });

/** Returns the first complete {...} object in the text, ignoring anything after it. */
const firstObject = (text: string): string | null => {
  const start = text.indexOf("{");
  if (start < 0) return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
    } else if (ch === '"') inString = true;
    else if (ch === "{") depth++;
    else if (ch === "}" && --depth === 0) return text.slice(start, i + 1);
  }
  return null;
};

const parseQuestion = (text: string) => {
  const json = firstObject(text);
  if (!json) return null;
  try {
    return generated.parse(JSON.parse(json));
  } catch {
    return null;
  }
};

const askForQuestion = async (source: Source) => {
  for (let attempt = 1; attempt <= 3; attempt++) {
    const res = await generateWithRetry({
      model: process.env.GEMINI_MODEL ?? "gemini-2.5-flash",
      contents: `Here is one source from a knowledge base.
Write ONE specific question that can be answered ONLY from this source. Avoid generic questions like
"what is this about". The question must make sense on its own, without saying "the source" or "the video".
Write the same question in English, Spanish and French, plus a one-sentence expected answer in English.
Return JSON: {"en": string, "es": string, "fr": string, "expectedAnswer": string}

SOURCE (${source.title}):
${source.text}`,
      config: { responseMimeType: "application/json", temperature: 0.3 },
    });
    const parsed = parseQuestion(res.text ?? "");
    if (parsed) return parsed;
  }
  return null;
};

const main = async () => {
  const sources = await loadSources();
  console.log(`Generating questions for ${sources.length} sources...`);
  const rows: object[] = [];
  let n = 0;

  for (const source of sources) {
    const q = await askForQuestion(source);
    if (!q) {
      console.log(`  ${source.kind} ${JSON.stringify(source.ref)} SKIPPED (unreadable output)`);
      continue;
    }
    for (const lang of ["en", "es", "fr"] as const) {
      rows.push({ id: `q${++n}`, lang, question: q[lang], expectedAnswer: q.expectedAnswer, kind: source.kind, ref: source.ref, title: source.title });
    }
    console.log(`  ${source.kind} ${JSON.stringify(source.ref)} done`);
  }

  mkdirSync("eval", { recursive: true });
  writeFileSync("eval/questions.json", JSON.stringify(rows, null, 2));
  console.log(`Wrote ${rows.length} questions to eval/questions.json`);
  await sql.end();
};

main().catch((e) => {
  console.error(e);
  process.exit(1);
});