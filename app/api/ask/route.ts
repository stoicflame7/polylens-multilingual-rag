import { NextResponse } from "next/server";
import { z } from "zod";
import { runPipeline } from "@/lib/pipeline";

export const maxDuration = 120;

const body = z.object({ question: z.string().min(3), videoId: z.string().optional() });

export const POST = async (req: Request) => {
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Send { question }." }, { status: 400 });
  const { question, videoId } = parsed.data;

  try {
    const r = await runPipeline(question, videoId);
    return NextResponse.json({
      answer: r.answer,
      verified: r.verified,
      unsupportedClaims: r.unsupportedClaims,
      attempts: r.attempts,
      citations: r.citedHits.map(({ text: _text, ...rest }) => rest),
      retrieved: r.hits.map((h) => `${h.kind}:${h.label}`),
    });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Failed." }, { status: 500 });
  }
};