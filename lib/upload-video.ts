import { GoogleGenAI } from "@google/genai";
import { createHash } from "node:crypto";
import { PROMPT } from "./gemini";
import { generateWithRetry } from "./retry";
import { summarySchema, withSeconds } from "./schema";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Same file content always gets the same id, so re-uploading replaces instead of duplicating. */
export const videoIdFor = (data: Buffer) => `up_${createHash("sha256").update(data).digest("hex").slice(0, 16)}`;

export const summarizeUpload = async (data: Buffer, mimeType: string) => {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });

  let file = await ai.files.upload({
    file: new Blob([new Uint8Array(data)], { type: mimeType }),
    config: { mimeType },
  });

  // Gemini needs a moment to process an uploaded video.
  while (String(file.state) === "PROCESSING") {
    await sleep(3000);
    file = await ai.files.get({ name: file.name! });
  }
  if (String(file.state) !== "ACTIVE" || !file.uri) throw new Error("Gemini could not process this video.");

  try {
    const response = await generateWithRetry({
      model: process.env.GEMINI_MODEL ?? "gemini-2.5-flash",
      contents: [{ role: "user", parts: [{ fileData: { fileUri: file.uri, mimeType } }, { text: PROMPT }] }],
      config: { responseMimeType: "application/json", temperature: 0.2 },
    });
    if (!response.text) throw new Error("The model returned an empty response.");
    return withSeconds(summarySchema.parse(JSON.parse(response.text)));
  } finally {
    // Don't leave the video stored on Google's side.
    await ai.files.delete({ name: file.name! }).catch(() => undefined);
  }
};