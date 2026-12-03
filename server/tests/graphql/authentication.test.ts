import { describe, expect, it } from "vitest";
import { sendGraphQL } from "../utils/app.js";
import { signIn } from "../utils/auth.js";
import { createEdition, createUser } from "../utils/factories.js";

const EDITIONS = /* GraphQL */ `
  query Editions {
    editions {
      id
    }
  }
`;

describe("Accès à l'API GraphQL", () => {
  it("refuse une requête GraphQL sans session", async () => {
    await createEdition();

    const response = await sendGraphQL({ query: EDITIONS });

    expect(response.statusCode).toBe(401);
    expect(response.data).toBeUndefined();
  });

  it.each(["user", "admin"] as const)(
    "accepte une requête GraphQL avec une session (rôle %s)",
    async (role) => {
      const edition = await createEdition();
      const cookie = await signIn(await createUser({ role }));

      const response = await sendGraphQL<{ editions: { id: number }[] }>({
        query: EDITIONS,
        cookie,
      });

      expect(response.statusCode).toBe(200);
      expect(response.data?.editions).toEqual([{ id: edition.id }]);
    },
  );
});
