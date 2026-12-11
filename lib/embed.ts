import { GoogleGenAI } from "@google/genai";

const DIMENSIONS = 768;

// Smaller-than-default embeddings are not unit length, so normalise them.
const normalise = (v: number[]): number[] => {
  const norm = Math.sqrt(v.reduce((sum, x) => sum + x * x, 0)) || 1;
  return v.map((x) => x / norm);
};

const embed = async (texts: string[], taskType: "RETRIEVAL_DOCUMENT" | "RETRIEVAL_QUERY") => {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
  const res = await ai.models.embedContent({
    model: process.env.EMBED_MODEL ?? "gemini-embedding-001",
    contents: texts,
    config: { taskType, outputDimensionality: DIMENSIONS },
  });
  const vectors = res.embeddings?.map((e) => e.values ?? []) ?? [];
  if (vectors.length !== texts.length) throw new Error("Embedding count mismatch.");
  return vectors.map(normalise);
};

export const embedDocuments = (texts: string[]) => embed(texts, "RETRIEVAL_DOCUMENT");
export const embedQuery = async (text: string) => (await embed([text], "RETRIEVAL_QUERY"))[0];

/** pgvector accepts a vector as the string "[0.1,0.2,...]". */
export const toVector = (v: number[]) => `[${v.join(",")}]`;
