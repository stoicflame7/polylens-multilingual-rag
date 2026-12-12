import postgres from "postgres";

const sql = postgres(process.env.DATABASE_URL, { ssl: "require" });
const rows = await sql`select time_label, left(english, 90) as english from segments order by video_id, start_seconds`;
for (const r of rows) console.log(r.time_label, "|", r.english);
console.log(rows.length, "segments");
await sql.end();
