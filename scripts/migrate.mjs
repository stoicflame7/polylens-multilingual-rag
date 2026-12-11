import postgres from "postgres";

const sql = postgres(process.env.DATABASE_URL, { ssl: "require" });

await sql`create extension if not exists vector`;

await sql`
  create table if not exists videos (
    id text primary key,
    title text not null,
    source_language text not null,
    summary text not null,
    created_at timestamptz not null default now()
  )`;

await sql`
  create table if not exists segments (
    id serial primary key,
    video_id text not null references videos(id) on delete cascade,
    start_seconds int not null,
    time_label text not null,
    speech text not null,
    on_screen text not null default '',
    english text not null,
    embedding vector(768)
  )`;

await sql`
  create index if not exists segments_embedding_idx
  on segments using hnsw (embedding vector_cosine_ops)`;

console.log("Migration done");
await sql.end();
