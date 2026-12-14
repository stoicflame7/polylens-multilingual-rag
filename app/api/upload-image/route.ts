import { NextResponse } from "next/server";
import { analyseImage } from "@/lib/image";
import { saveImage } from "@/lib/image-store";

export const maxDuration = 120;

const MAX_BYTES = 5 * 1024 * 1024;
const TYPES = ["image/png", "image/jpeg", "image/webp"];

export const POST = async (req: Request) => {
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");

  if (!(file instanceof File)) return NextResponse.json({ error: "Send an image as form field 'file'." }, { status: 400 });
  if (!TYPES.includes(file.type)) return NextResponse.json({ error: "Only PNG, JPEG or WebP images are supported." }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: "Image is over 5 MB." }, { status: 400 });

  try {
    const data = Buffer.from(await file.arrayBuffer());
    const analysis = await analyseImage(data, file.type);
    const imageId = await saveImage(file.name, file.type, data, analysis);
    return NextResponse.json({ imageId, filename: file.name, ...analysis });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Failed." }, { status: 500 });
  }
};
