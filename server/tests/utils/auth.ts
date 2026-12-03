import { getTestApp } from "./app.js";
import type { TestUser } from "./factories.js";

/**
 * Se connecte via la vraie route Better Auth et renvoie le cookie de session,
 * à passer à `sendGraphQL({ cookie })`.
 */
export async function signIn(
  testUser: Pick<TestUser, "username" | "password">,
): Promise<string> {
  const app = await getTestApp();
  const response = await app.inject({
    method: "POST",
    url: "/api/auth/sign-in/username",
    headers: { origin: process.env.FRONTEND_URL ?? "http://localhost:5173" },
    payload: { username: testUser.username, password: testUser.password },
  });
  if (response.statusCode !== 200) {
    throw new Error(
      `Connexion impossible (${response.statusCode}) : ${response.body}`,
    );
  }

  const setCookie = response.headers["set-cookie"];
  const cookies = Array.isArray(setCookie) ? setCookie : [setCookie ?? ""];
  const sessionCookie = cookies
    .map((cookie) => cookie.split(";")[0]!)
    .find((cookie) => cookie.includes("session_token="));
  if (!sessionCookie) {
    throw new Error("Aucun cookie de session renvoyé par Better Auth");
  }
  return sessionCookie;
}
