import { sql } from "@/lib/db";

export const GET = async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const [row] = await sql<{ mime_type: string; data: Buffer }[]>`
    select mime_type, data from images where id = ${Number(id) || 0}`;
  if (!row) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(row.data), {
    headers: { "Content-Type": row.mime_type, "Cache-Control": "private, max-age=3600" },
  });
};