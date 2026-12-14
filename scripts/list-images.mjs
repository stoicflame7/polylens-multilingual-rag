import postgres from "postgres";

const sql = postgres(process.env.DATABASE_URL, { ssl: "require" });
console.log(await sql`select id, filename, title from images order by id`);
await sql.end();
