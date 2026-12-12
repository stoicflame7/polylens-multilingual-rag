import postgres from "postgres";

const sql = postgres(process.env.DATABASE_URL, { ssl: "require" });
const rows = await sql`
  select time_label, detail from segments
  where detail ilike '%infini%' or english ilike '%infini%' or on_screen ilike '%infini%' or speech ilike '%infini%'`;
console.log(rows.length, "segments mention infinity");
for (const r of rows) console.log(r.time_label, "|", r.detail);
await sql.end();
