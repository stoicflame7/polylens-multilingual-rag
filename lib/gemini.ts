import { generateWithRetry } from "@/lib/retry";
import { GoogleGenAI } from "@google/genai";
import { summarySchema, withSeconds } from "./schema";
import { canonicalUrl } from "./youtube";

export const PROMPT = `You are analysing a video that is in Spanish or French.
Watch it and listen to it. Return ONLY JSON with this exact shape:
{
  "title": string,
  "sourceLanguage": "Spanish" | "French" | "English" | "Other",
  "summary": string,
  "segments": [
    { "time": "MM:SS", "speech": string, "onScreen": string, "english": string, "detail": string }
  ]
}
Field rules:
- title: short English title.
- summary: 3-5 sentence English summary.
- segments: 10-20 items, in order, covering the whole video.
- time: the real start of the segment, "MM:SS" ("H:MM:SS" if over an hour).
- speech: a key line spoken, in the ORIGINAL language.
- onScreen: slide or on-screen text in the ORIGINAL language, "" if none.
- english: English explanation of that segment.
- detail: 2-3 English sentences stating the actual facts, definitions, numbers or steps explained in that segment, not just its topic.
- Start a new segment at least every 30-40 seconds and cover the whole video: the last segment must start within the final 40 seconds.
- Every question asked, definition, number and conclusion stated in the video must appear in some segment detail.
Write every explanation in English. Only describe what is actually in the video.
Never invent timestamps.`;

export const summarizeYouTube = async (videoId: string) => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("GEMINI_API_KEY is not set. Add it to .env.local");

  const ai = new GoogleGenAI({ apiKey });
  const response = await generateWithRetry({
    model: process.env.GEMINI_MODEL ?? "gemini-2.5-flash",
    contents: [
      {
        role: "user",
        parts: [
          { fileData: { fileUri: canonicalUrl(videoId), mimeType: "video/*" } },
          { text: PROMPT },
        ],
      },
    ],
    config: { responseMimeType: "application/json", temperature: 0.2 },
  });

  const text = response.text;
  if (!text) throw new Error("The model returned an empty response.");
  return withSeconds(summarySchema.parse(JSON.parse(text)));
};
