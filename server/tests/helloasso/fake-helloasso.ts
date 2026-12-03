import { delay, http, HttpResponse } from "msw";
import { mswServer } from "../utils/msw.js";
import type { HelloAssoOrderFixture } from "./fixtures/orders.js";
import { tokenResponse } from "./fixtures/token.js";

const HELLO_ASSO_API = "https://api.helloasso.com";
/** Taille de page par défaut de l'API v5 (paramètre `pageSize`). */
const DEFAULT_PAGE_SIZE = 20;

export type FakeHelloAssoOptions = {
  /** Commandes enregistrées que le faux HelloAsso renvoie. */
  orders: HelloAssoOrderFixture[];
  /** Latence simulée sur la liste des commandes (synchros parallèles). */
  latencyMs?: number;
};

export type FakeHelloAsso = {
  /** Requêtes reçues sur la liste des commandes, dans l'ordre. */
  orderRequests: URL[];
};

/**
 * Simule l'API HelloAsso v5 avec MSW : jeton OAuth et liste paginée des
 * commandes d'un formulaire.
 *
 * Comportement reproduit (spécification OpenAPI v5) :
 * - filtre sur la date de la commande, `from` inclus et `to` exclu ;
 * - pages de `pageSize` commandes (20 par défaut), suivantes demandées avec
 *   `continuationToken`.
 *
 * Fin de pagination : la spécification ne la décrit pas. On suppose le cas le
 * plus exigeant pour le client : un nouveau `continuationToken` est renvoyé à
 * chaque page, y compris la dernière, et la page qui suit la dernière est vide
 * (`data: []`). Le client doit donc s'arrêter sur `pageIndex >= totalPages`
 * ou sur une page vide, pas sur l'absence de jeton.
 */
export function fakeHelloAsso({
  orders,
  latencyMs = 0,
}: FakeHelloAssoOptions): FakeHelloAsso {
  const orderRequests: URL[] = [];

  mswServer.use(
    http.post(`${HELLO_ASSO_API}/oauth2/token`, () =>
      HttpResponse.json(tokenResponse),
    ),
    http.get(
      `${HELLO_ASSO_API}/v5/organizations/:organizationSlug/forms/:formType/:formSlug/orders`,
      async ({ request }) => {
        const url = new URL(request.url);
        orderRequests.push(url);

        if (
          request.headers.get("authorization") !==
          `Bearer ${tokenResponse.access_token}`
        ) {
          return new HttpResponse(null, { status: 401 });
        }
        if (latencyMs > 0) {
          await delay(latencyMs);
        }

        const from = url.searchParams.get("from");
        const to = url.searchParams.get("to");
        const matchingOrders = orders.filter((order) => {
          const date = new Date(order.date).getTime();
          return (
            (!from || date >= new Date(from).getTime()) &&
            (!to || date < new Date(to).getTime())
          );
        });

        const pageSize = Number(
          url.searchParams.get("pageSize") ?? DEFAULT_PAGE_SIZE,
        );
        const pageIndex = decodeContinuationToken(
          url.searchParams.get("continuationToken"),
        );
        const totalPages = Math.ceil(matchingOrders.length / pageSize);

        return HttpResponse.json({
          data: matchingOrders.slice(
            (pageIndex - 1) * pageSize,
            pageIndex * pageSize,
          ),
          pagination: {
            pageSize,
            totalCount: matchingOrders.length,
            pageIndex,
            totalPages,
            continuationToken: encodeContinuationToken(pageIndex + 1),
          },
        });
      },
    ),
  );

  return { orderRequests };
}

function encodeContinuationToken(nextPageIndex: number): string {
  return Buffer.from(`page:${nextPageIndex}`).toString("base64");
}

function decodeContinuationToken(token: string | null): number {
  if (!token) {
    return 1;
  }
  return Number(Buffer.from(token, "base64").toString().split(":")[1]);
}
