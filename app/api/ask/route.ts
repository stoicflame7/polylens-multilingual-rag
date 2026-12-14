import { NextResponse } from "next/server";
import { z } from "zod";
import { answerFrom, mergeHits, retrieve } from "@/lib/rag";
import { verifyAnswer, type ClaimCheck } from "@/lib/verify";

export const maxDuration = 120;

const MAX_ATTEMPTS = 3;

const body = z.object({ question: z.string().min(3), videoId: z.string().optional() });

export const POST = async (req: Request) => {
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Send { question }." }, { status: 400 });
  const { question, videoId } = parsed.data;

  try {
    let hits = await retrieve(question, videoId);
    if (hits.length === 0) return NextResponse.json({ answer: "Nothing saved yet.", citations: [], verified: true, attempts: [] });

    const attempts: { attempt: number; unsupported: string[]; sources: number }[] = [];
    let out = await answerFrom(question, hits);
    let unsupported: ClaimCheck[] = [];

    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      const claims = await verifyAnswer(out.answer, hits);
      unsupported = claims.filter((c) => !c.supported);
      attempts.push({ attempt, unsupported: unsupported.map((c) => c.claim), sources: hits.length });

      if (unsupported.length === 0 || attempt === MAX_ATTEMPTS) break;

      // Search again using the unsupported claims, add any new sources, and rewrite the answer.
      const extra = await retrieve(`${question} ${unsupported.map((c) => c.claim).join(" ")}`, videoId);
      hits = mergeHits(hits, extra);
      out = await answerFrom(question, hits);
    }

    const citations = hits
      .map((h, i) => ({ id: `S${i + 1}`, ...h }))
      .filter((h) => out.cited.includes(h.id))
      .map(({ text: _text, ...rest }) => rest);

    return NextResponse.json({
      answer: out.answer,
      verified: unsupported.length === 0,
      unsupportedClaims: unsupported.map((c) => c.claim),
      attempts,
      citations,
      retrieved: hits.map((h) => `${h.kind}:${h.label}`),
    });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Failed." }, { status: 500 });
  }
};