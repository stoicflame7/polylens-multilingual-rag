import { sql } from "./db";
import { embedDocuments, toVector } from "./embed";
import type { PdfAnalysis } from "./pdf";

/** Saves a PDF and its pages (with embeddings) and returns the document id. */
export const savePdf = async (filename: string, doc: PdfAnalysis): Promise<number> => {
  const vectors = await embedDocuments(doc.pages.map((p) => `${p.english}\n${p.original}`));

  return sql.begin(async (tx) => {
    // Re-uploading the same filename replaces the old copy.
    await tx`delete from documents where filename = ${filename}`;

    const [row] = await tx<{ id: number }[]>`
      insert into documents (filename, title, source_language, summary)
      values (${filename}, ${doc.title}, ${doc.sourceLanguage}, ${doc.summary})
      returning id`;

    for (const [i, p] of doc.pages.entries()) {
      await tx`
        insert into pages (document_id, page_number, original, english, embedding)
        values (${row.id}, ${p.page}, ${p.original}, ${p.english}, ${toVector(vectors[i])}::vector)`;
    }
    return row.id;
  });
};
