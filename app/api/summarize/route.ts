import { NextResponse } from "next/server";
import { z } from "zod";
import { summarizeYouTube } from "@/lib/gemini";
import { saveVideo } from "@/lib/store";
import { parseYouTubeId } from "@/lib/youtube";

export const maxDuration = 120;

const body = z.object({ url: z.string().min(1) });

export const POST = async (req: Request) => {
  const parsed = body.safeParse(await req.json().catch(() => null));
  const id = parsed.success ? parseYouTubeId(parsed.data.url) : null;

  if (!id) {
    return NextResponse.json({ error: "Paste a valid public YouTube link." }, { status: 400 });
  }

  try {
    const result = await summarizeYouTube(id);

    let saved = true;
    let saveError: string | undefined;
    try {
      await saveVideo(id, result);
    } catch (e) {
      saved = false;
      saveError = e instanceof Error ? e.message : "Could not save.";
      console.error("saveVideo failed:", e);
    }

    return NextResponse.json({ id, saved, saveError, ...result });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Something went wrong.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
};
