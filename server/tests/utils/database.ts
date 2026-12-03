import { sql } from "drizzle-orm";
import { db } from "../../src/db/index.js";

/** Vide toutes les tables applicatives et remet les identités à zéro. */
export async function truncateAllTables(): Promise<void> {
  const { rows } = await db.execute<{ tablename: string }>(
    sql`SELECT tablename FROM pg_tables WHERE schemaname = 'public'`,
  );
  if (rows.length === 0) {
    return;
  }
  const tables = rows
    .map(({ tablename }) => `"public"."${tablename.replace(/"/g, '""')}"`)
    .join(", ");
  await db.execute(sql.raw(`TRUNCATE ${tables} RESTART IDENTITY CASCADE`));
}

export async function closeTestDatabase(): Promise<void> {
  await db.$client.end();
}
