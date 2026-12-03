import { defineConfig } from "vitest/config";
import { getTestDatabaseUrl } from "./tests/utils/test-database-url.js";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    globalSetup: ["./tests/utils/global-setup.ts"],
    setupFiles: ["./tests/utils/setup.ts"],
    // Une seule base partagée : les fichiers de test tournent l'un après l'autre.
    fileParallelism: false,
    // Fixées avant le chargement de tout module applicatif (`db` est créée à
    // l'import). `dotenv` ne surcharge pas une variable déjà définie.
    env: {
      DATABASE_URL: getTestDatabaseUrl(),
      BETTER_AUTH_SECRET: "test-secret-test-secret-test-secret",
      BETTER_AUTH_URL: "http://localhost:3000",
      FRONTEND_URL: "http://localhost:5173",
      HELLO_ASSO_CLIENT_ID: "test-client-id",
      HELLO_ASSO_CLIENT_SECRET: "test-client-secret",
      HELLO_ASSO_ORGANIZATION_SLUG: "test-organization",
    },
  },
});
