import { http, passthrough } from "msw";
import { setupServer } from "msw/node";

const LOCAL_ORIGINS = ["http://localhost", "http://127.0.0.1", "http://[::1]"];

/** Les requêtes vers un hôte local ne sont jamais simulées. */
const localPassthroughHandlers = LOCAL_ORIGINS.flatMap((origin) => [
  http.all(`${origin}/*`, () => passthrough()),
  http.all(`${origin}:*/*`, () => passthrough()),
]);

/**
 * Serveur MSW partagé : simule les API externes (HelloAsso…) au niveau HTTP.
 * Les tests ajoutent leurs handlers avec `mswServer.use(...)` ; ils sont
 * retirés après chaque test (les handlers locaux restent).
 */
export const mswServer = setupServer(...localPassthroughHandlers);

/**
 * Toute requête non simulée vers un hôte externe échoue (erreur réseau) et
 * fait échouer le test : aucun test ne doit atteindre le vrai HelloAsso.
 */
export function startMswServer(): void {
  mswServer.listen({ onUnhandledFrame: "error" });
}
