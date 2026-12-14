import { z } from "zod";
import { describeSources, type Hit } from "./rag";
import { generateWithRetry } from "./retry";

const verifySchema = z.object({
  claims: z.array(z.object({ claim: z.string(), supported: z.boolean(), evidence: z.string().default("") })),
});

export type ClaimCheck = z.infer<typeof verifySchema>["claims"][number];

/** A second, independent pass: is each claim in the answer actually stated in the sources? */
export const verifyAnswer = async (answer: string, hits: Hit[]): Promise<ClaimCheck[]> => {
  const res = await generateWithRetry({
    model: process.env.GEMINI_MODEL ?? "gemini-2.5-flash",
    contents: `You are a strict fact checker. Split the ANSWER into its separate factual claims.
For each claim, decide if the SOURCES directly state it. A claim is supported only if a source says it
or clearly implies it. If a claim adds details the sources do not contain, mark it unsupported.
Return JSON: {"claims": [{"claim": string, "supported": boolean, "evidence": "S1"}]}
("evidence" is the source ID, or "" when unsupported.)
If the answer only says the information is not in the sources, return {"claims": []}.

ANSWER:
${answer}

SOURCES:
${describeSources(hits)}`,
    config: { responseMimeType: "application/json", temperature: 0 },
  });
  return verifySchema.parse(JSON.parse(res.text ?? '{"claims":[]}')).claims;
};