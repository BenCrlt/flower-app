const DEFAULT_TEST_DATABASE_URL =
  "postgresql://admin:admin@localhost:5432/flower-app-test";

/**
 * URL de la base de test. Surchargeable avec `TEST_DATABASE_URL` (par exemple
 * `.../flower-app-test-68` pour isoler des exécutions en parallèle).
 * Refuse toute base dont le nom ne contient pas « test », pour ne jamais vider
 * la base de dev par erreur.
 */
export function getTestDatabaseUrl(): string {
  const url = process.env.TEST_DATABASE_URL || DEFAULT_TEST_DATABASE_URL;
  const databaseName = getDatabaseName(url);
  if (!databaseName.includes("test")) {
    throw new Error(
      `La base de test doit contenir « test » dans son nom (reçu : ${databaseName})`,
    );
  }
  return url;
}

export function getDatabaseName(url: string): string {
  return decodeURIComponent(new URL(url).pathname.replace(/^\//, ""));
}
