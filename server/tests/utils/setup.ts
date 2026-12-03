import { afterAll, afterEach, beforeAll, beforeEach } from "vitest";
import { closeTestApp } from "./app.js";
import { mswServer, startMswServer } from "./msw.js";
import { closeTestDatabase, truncateAllTables } from "./database.js";

beforeAll(() => {
  startMswServer();
});

// Vidée avant (et non après) chaque test : un test qui plante ne pollue pas
// le suivant.
beforeEach(async () => {
  await truncateAllTables();
});

afterEach(() => {
  mswServer.resetHandlers();
});

afterAll(async () => {
  mswServer.close();
  await closeTestApp();
  await closeTestDatabase();
});
