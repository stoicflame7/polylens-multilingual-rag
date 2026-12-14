import { GoogleGenAI } from "@google/genai";

/** Running totals of Gemini chat-model usage, read by the benchmark. */
export const usage = { calls: 0, inputTokens: 0, outputTokens: 0 };

export const resetUsage = () => {
  usage.calls = 0;
  usage.inputTokens = 0;
  usage.outputTokens = 0;
};

const TRANSIENT = /503|429|500|UNAVAILABLE|high demand|RESOURCE_EXHAUSTED/i;

type Params = Parameters<GoogleGenAI["models"]["generateContent"]>[0];

export const generateWithRetry = async (params: Params, attempts = 4) => {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await ai.models.generateContent(params);
      usage.calls += 1;
      usage.inputTokens += res.usageMetadata?.promptTokenCount ?? 0;
      usage.outputTokens +=
        (res.usageMetadata?.candidatesTokenCount ?? 0) + (res.usageMetadata?.thoughtsTokenCount ?? 0);
      return res;
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      if (attempt >= attempts || !TRANSIENT.test(message)) throw e;
      await new Promise((r) => setTimeout(r, 2000 * 2 ** (attempt - 1)));
    }
  }
};