import { GoogleGenAI } from "@google/genai";
import { NextResponse } from "next/server";
import { z } from "zod";
import { sql } from "@/lib/db";
import { embedQuery, toVector } from "@/lib/embed";

export const maxDuration = 60;

const body = z.object({ question: z.string().min(3), videoId: z.string().optional() });
const answerSchema = z.object({ answer: z.string(), cited: z.array(z.string()) });

type Row = { video_id: string; title: string; time_label: string; start_seconds: number; english: string; detail: string; speech: string; on_screen: string };

export const POST = async (req: Request) => {
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Send { question }." }, { status: 400 });
  const { question, videoId } = parsed.data;

  try {
    const vector = toVector(await embedQuery(question));
    const rows = await sql<Row[]>`
      select s.video_id, v.title, s.time_label, s.start_seconds, s.english, s.detail, s.speech, s.on_screen
      from segments s join videos v on v.id = s.video_id
      where ${videoId ?? null}::text is null or s.video_id = ${videoId ?? null}
      order by s.embedding <=> ${vector}::vector
      limit 5`;

    if (rows.length === 0) return NextResponse.json({ answer: "No videos saved yet.", citations: [] });

    const context = rows
      .map((r) => `[${r.time_label}] (${r.title})\nEnglish: ${r.english}\nDetail: ${r.detail}\nSpoken: ${r.speech}\nOn screen: ${r.on_screen}`)
      .join("\n\n");

    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
    const res = await ai.models.generateContent({
      model: process.env.GEMINI_MODEL ?? "gemini-2.5-flash",
      contents: `Answer the question in English using ONLY the video segments below.
If a segment only covers the topic without giving the detail, say what the video covers and cite that time. Say the answer is not in the video only if no segment is relevant. Return JSON: {"answer": string, "cited": ["MM:SS", ...]}
where "cited" lists only the segment times you actually used.

Question: ${question}

Segments:
${context}`,
      config: { responseMimeType: "application/json", temperature: 0.2 },
    });

    const out = answerSchema.parse(JSON.parse(res.text ?? "{}"));
    const citations = rows.filter((r) => out.cited.includes(r.time_label));
    return NextResponse.json({ answer: out.answer, citations, retrieved: rows.map((r) => r.time_label) });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Failed." }, { status: 500 });
  }
};
