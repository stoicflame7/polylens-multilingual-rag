import postgres from "postgres";

const sql = postgres(process.env.DATABASE_URL, { ssl: "require" });
const deleted = await sql`delete from documents where filename = ${process.argv[2]} returning id, filename`;
console.log("deleted:", deleted);
const left = await sql`select id, filename, title from documents order by id`;
console.log("remaining:", left);
await sql.end();
