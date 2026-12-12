import { generateWithRetry } from "@/lib/retry";
import { GoogleGenAI } from "@google/genai";
import { z } from "zod";

export const pdfSchema = z.object({
  title: z.string(),
  sourceLanguage: z.enum(["Spanish", "French", "English", "Other"]),
  summary: z.string(),
  pages: z
    .array(z.object({ page: z.number().int().positive(), original: z.string(), english: z.string() }))
    .min(1),
});

export type PdfAnalysis = z.infer<typeof pdfSchema>;

const PROMPT = `You are reading a PDF that is in Spanish or French. Return ONLY JSON:
{
  "title": string,
  "sourceLanguage": "Spanish" | "French" | "English" | "Other",
  "summary": string,
  "pages": [ { "page": number, "original": string, "english": string } ]
}
Rules:
- title: short English title. summary: 3-5 English sentences.
- One item per PDF page, in order. "page" is the physical page number, starting at 1.
- original: the page's text in its ORIGINAL language, cleaned of layout noise.
- english: a faithful English translation of that page's content (not a summary).
  For tables or figures, describe what they show in English.
- Only include what is on the page. Never invent text.`;

export const analysePdf = async (pdf: Buffer): Promise<PdfAnalysis> => {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
  const response = await generateWithRetry({
    model: process.env.GEMINI_MODEL ?? "gemini-2.5-flash",
    contents: [
      {
        role: "user",
        parts: [{ inlineData: { mimeType: "application/pdf", data: pdf.toString("base64") } }, { text: PROMPT }],
      },
    ],
    config: { responseMimeType: "application/json", temperature: 0.2 },
  });
  if (!response.text) throw new Error("The model returned an empty response.");
  return pdfSchema.parse(JSON.parse(response.text));
};
