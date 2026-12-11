import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { embedQuery, toVector } from "@/lib/embed";

export const GET = async (req: Request) => {
  const q = new URL(req.url).searchParams.get("q")?.trim();
  if (!q) return NextResponse.json({ error: "Missing ?q= question." }, { status: 400 });

  try {
    const vector = toVector(await embedQuery(q));

    // <=> is cosine distance in pgvector, so 1 - distance = similarity.
    const rows = await sql`
      select s.video_id, v.title, s.time_label, s.start_seconds, s.english, s.speech, s.on_screen,
             1 - (s.embedding <=> ${vector}::vector) as score
      from segments s
      join videos v on v.id = s.video_id
      order by s.embedding <=> ${vector}::vector
      limit 5`;

    return NextResponse.json({ query: q, results: rows });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Search failed.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
};
