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

/**
 * Attend qu'au moins une requête de la base de test soit bloquée par un
 * verrou : sert à orchestrer deux transactions concurrentes.
 */
export async function waitForLockWait(timeoutMs = 5000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const { rows } = await db.execute<{ waiting: number }>(
      sql`SELECT count(*)::int AS waiting FROM pg_stat_activity
          WHERE datname = current_database() AND wait_event_type = 'Lock'`,
    );
    if ((rows[0]?.waiting ?? 0) > 0) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error("Aucune requête n'attend un verrou");
}
