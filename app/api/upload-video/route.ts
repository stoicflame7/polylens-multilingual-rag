import { NextResponse } from "next/server";
import { saveVideo } from "@/lib/store";
import { summarizeUpload, videoIdFor } from "@/lib/upload-video";

export const maxDuration = 300;

const MAX_BYTES = 50 * 1024 * 1024;
const TYPES = ["video/mp4", "video/webm", "video/quicktime"];

export const POST = async (req: Request) => {
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");

  if (!(file instanceof File)) return NextResponse.json({ error: "Send a video as form field 'file'." }, { status: 400 });
  if (!TYPES.includes(file.type)) return NextResponse.json({ error: "Only MP4, WebM or MOV videos are supported." }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: "Video is over 50 MB." }, { status: 400 });

  try {
    const data = Buffer.from(await file.arrayBuffer());
    const id = videoIdFor(data);
    const analysis = await summarizeUpload(data, file.type);
    await saveVideo(id, analysis);
    return NextResponse.json({ id, filename: file.name, ...analysis });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Failed." }, { status: 500 });
  }
};