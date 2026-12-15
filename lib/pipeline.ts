import { answerFrom, mergeHits, retrieve, type Hit } from "./rag";
import { verifyAnswer, type ClaimCheck } from "./verify";

const MAX_ATTEMPTS = 3;

export type Attempt = { attempt: number; unsupported: string[]; sources: number };

export type PipelineResult = {
  answer: string;
  verified: boolean;
  unsupportedClaims: string[];
  attempts: Attempt[];
  firstHits: Hit[]; // what the first search returned, before any re-search
  hits: Hit[]; // everything the final answer could use
  citedHits: (Hit & { id: string })[];
};

/** Search, answer, fact-check, and re-search up to MAX_ATTEMPTS times. */
export const runPipeline = async (question: string, videoId?: string): Promise<PipelineResult> => {
  let hits = await retrieve(question, videoId);
  const firstHits = hits;

  if (hits.length === 0) {
    return { answer: "Nothing saved yet.", verified: true, unsupportedClaims: [], attempts: [], firstHits, hits, citedHits: [] };
  }

  const attempts: Attempt[] = [];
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

  const citedHits = hits.map((h, i) => ({ id: `S${i + 1}`, ...h })).filter((h) => out.cited.includes(h.id));

  return {
    answer: out.answer,
    verified: unsupported.length === 0,
    unsupportedClaims: unsupported.map((c) => c.claim),
    attempts,
    firstHits,
    hits,
    citedHits,
  };
};