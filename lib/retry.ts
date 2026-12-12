import { GoogleGenAI, type GenerateContentParameters } from "@google/genai";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const isTransient = (e: unknown): boolean => {
  const status = (e as { status?: number } | null)?.status;
  const message = e instanceof Error ? e.message : String(e);
  return status === 503 || status === 429 || status === 500 || /UNAVAILABLE|high demand|RESOURCE_EXHAUSTED|"code":(429|500|503)/.test(message);
};

/** Calls Gemini and retries with 2s, 4s, 8s pauses when the service is overloaded. */
export const generateWithRetry = async (params: GenerateContentParameters, attempts = 4) => {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
  for (let i = 0; ; i++) {
    try {
      return await ai.models.generateContent(params);
    } catch (e) {
      if (i >= attempts - 1 || !isTransient(e)) throw e;
      await sleep(2000 * 2 ** i);
    }
  }
};