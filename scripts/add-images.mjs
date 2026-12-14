import postgres from "postgres";

const sql = postgres(process.env.DATABASE_URL, { ssl: "require" });

await sql`
  create table if not exists images (
    id serial primary key,
    filename text not null,
    mime_type text not null,
    title text not null,
    source_language text not null,
    text_original text not null,
    text_english text not null,
    description text not null,
    data bytea not null,
    created_at timestamptz not null default now(),
    embedding vector(768)
  )`;

await sql`
  create index if not exists images_embedding_idx
  on images using hnsw (embedding vector_cosine_ops)`;

console.log("images table ready");
await sql.end();
