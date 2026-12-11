import postgres from "postgres";

const globalForDb = globalThis as unknown as { sql?: ReturnType<typeof postgres> };

// Reuse one connection pool across hot reloads in dev.
export const sql =
  globalForDb.sql ?? postgres(process.env.DATABASE_URL!, { ssl: "require", max: 5 });

if (process.env.NODE_ENV !== "production") globalForDb.sql = sql;
