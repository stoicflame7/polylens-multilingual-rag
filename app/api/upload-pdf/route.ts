import { NextResponse } from "next/server";
import { analysePdf } from "@/lib/pdf";
import { savePdf } from "@/lib/pdf-store";

export const maxDuration = 120;

const MAX_BYTES = 10 * 1024 * 1024; // keep PDFs small for now (about 10 pages)

export const POST = async (req: Request) => {
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");

  if (!(file instanceof File)) return NextResponse.json({ error: "Send a PDF as form field 'file'." }, { status: 400 });
  if (file.type !== "application/pdf") return NextResponse.json({ error: "Only PDF files are supported." }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: "PDF is over 10 MB." }, { status: 400 });

  try {
    const analysis = await analysePdf(Buffer.from(await file.arrayBuffer()));
    const documentId = await savePdf(file.name, analysis);
    return NextResponse.json({ documentId, filename: file.name, ...analysis });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Failed." }, { status: 500 });
  }
};
