import { sql } from "./db";
import { embedDocuments, toVector } from "./embed";
import type { ImageAnalysis } from "./image";

export const saveImage = async (filename: string, mimeType: string, data: Buffer, a: ImageAnalysis): Promise<number> => {
  const [vector] = await embedDocuments([`${a.description}\n${a.textEnglish}\n${a.textOriginal}`]);

  return sql.begin(async (tx) => {
    // Re-uploading the same filename replaces the old copy.
    await tx`delete from images where filename = ${filename}`;
    const [row] = await tx<{ id: number }[]>`
      insert into images (filename, mime_type, title, source_language, text_original, text_english, description, data, embedding)
      values (${filename}, ${mimeType}, ${a.title}, ${a.sourceLanguage}, ${a.textOriginal}, ${a.textEnglish}, ${a.description}, ${data}, ${toVector(vector)}::vector)
      returning id`;
    return row.id;
  });
};
