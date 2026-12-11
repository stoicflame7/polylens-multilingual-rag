import { sql } from "./db";
import { embedDocuments, toVector } from "./embed";
import type { VideoSummary, Segment } from "./schema";

type Analysed = VideoSummary & { segments: Segment[] };

/** Text embedded for each segment: English + original speech + on-screen text. */
const segmentText = (s: Segment) => [s.english, s.detail, s.speech, s.onScreen].filter(Boolean).join("\n");

export const saveVideo = async (id: string, v: Analysed) => {
  const vectors = await embedDocuments(v.segments.map(segmentText));

  await sql.begin(async (tx) => {
    await tx`
      insert into videos (id, title, source_language, summary)
      values (${id}, ${v.title}, ${v.sourceLanguage}, ${v.summary})
      on conflict (id) do update
        set title = excluded.title, source_language = excluded.source_language, summary = excluded.summary`;

    // Re-analysing a video replaces its old segments.
    await tx`delete from segments where video_id = ${id}`;

    for (const [i, s] of v.segments.entries()) {
      await tx`
        insert into segments (video_id, start_seconds, time_label, speech, on_screen, english, detail, embedding)
        values (${id}, ${s.start}, ${s.time}, ${s.speech}, ${s.onScreen}, ${s.english}, ${s.detail}, ${toVector(vectors[i])}::vector)`;
    }
  });
};
