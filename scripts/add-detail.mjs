import postgres from "postgres";

const sql = postgres(process.env.DATABASE_URL, { ssl: "require" });
await sql`alter table segments add column if not exists detail text not null default ''`;
console.log("detail column added");
await sql.end();
