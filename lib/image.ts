import { z } from "zod";
import { generateWithRetry } from "@/lib/retry";

export const imageSchema = z.object({
  title: z.string(),
  sourceLanguage: z.enum(["Spanish", "French", "English", "Other"]),
  textOriginal: z.string(), // all readable text, original language ("" if none)
  textEnglish: z.string(), // English translation of that text
  description: z.string(), // English description of what the image shows
});

export type ImageAnalysis = z.infer<typeof imageSchema>;

const PROMPT = `You are looking at an image that contains Spanish or French content. Return ONLY JSON:
{
  "title": string,
  "sourceLanguage": "Spanish" | "French" | "English" | "Other",
  "textOriginal": string,
  "textEnglish": string,
  "description": string
}
Rules:
- title: short English title.
- textOriginal: every piece of readable text, in its ORIGINAL language, in reading order. "" if there is none.
- textEnglish: a faithful English translation of that text.
- description: 2-4 English sentences about what the image shows (layout, diagrams, objects).
- Only report what is visible. Never invent text.`;

export const analyseImage = async (image: Buffer, mimeType: string): Promise<ImageAnalysis> => {
  const response = await generateWithRetry({
    model: process.env.GEMINI_MODEL ?? "gemini-2.5-flash",
    contents: [
      {
        role: "user",
        parts: [{ inlineData: { mimeType, data: image.toString("base64") } }, { text: PROMPT }],
      },
    ],
    config: { responseMimeType: "application/json", temperature: 0.2 },
  });
  if (!response.text) throw new Error("The model returned an empty response.");
  return imageSchema.parse(JSON.parse(response.text));
};
