import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";
import { getDatabaseName, getTestDatabaseUrl } from "./test-database-url.js";

/** Crée la base de test si besoin, puis applique les migrations Drizzle. */
export default async function globalSetup(): Promise<void> {
  const testDatabaseUrl = getTestDatabaseUrl();
  await createDatabaseIfMissing(testDatabaseUrl);

  const pool = new pg.Pool({ connectionString: testDatabaseUrl });
  try {
    await migrate(drizzle(pool), { migrationsFolder: "./drizzle" });
  } finally {
    await pool.end();
  }
}

async function createDatabaseIfMissing(databaseUrl: string): Promise<void> {
  const databaseName = getDatabaseName(databaseUrl);
  const maintenanceUrl = new URL(databaseUrl);
  maintenanceUrl.pathname = "/postgres";

  const client = new pg.Client({ connectionString: maintenanceUrl.toString() });
  await client.connect();
  try {
    const { rowCount } = await client.query(
      "SELECT 1 FROM pg_database WHERE datname = $1",
      [databaseName],
    );
    if (!rowCount) {
      const quotedName = `"${databaseName.replace(/"/g, '""')}"`;
      await client.query(`CREATE DATABASE ${quotedName}`);
    }
  } finally {
    await client.end();
  }
}
