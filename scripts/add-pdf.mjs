import postgres from "postgres";

const sql = postgres(process.env.DATABASE_URL, { ssl: "require" });

await sql`
  create table if not exists documents (
    id serial primary key,
    filename text not null,
    title text not null,
    source_language text not null,
    summary text not null,
    created_at timestamptz not null default now()
  )`;

await sql`
  create table if not exists pages (
    id serial primary key,
    document_id int not null references documents(id) on delete cascade,
    page_number int not null,
    original text not null,
    english text not null,
    embedding vector(768)
  )`;

await sql`
  create index if not exists pages_embedding_idx
  on pages using hnsw (embedding vector_cosine_ops)`;

console.log("PDF tables ready");
await sql.end();
