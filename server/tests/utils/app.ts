import type { FastifyInstance } from "fastify";
import { buildApp } from "../../src/app.js";

let app: FastifyInstance | null = null;

/** Application Fastify en mémoire (aucun port n'est ouvert), une par fichier. */
export async function getTestApp(): Promise<FastifyInstance> {
  if (!app) {
    app = buildApp({ logger: false });
    await app.ready();
  }
  return app;
}

export async function closeTestApp(): Promise<void> {
  await app?.close();
  app = null;
}

export type GraphQLErrorPayload = {
  message: string;
  extensions?: Record<string, unknown>;
};

export type GraphQLResponse<TData> = {
  statusCode: number;
  data?: TData | null;
  errors?: GraphQLErrorPayload[];
};

export type SendGraphQLOptions<TVariables> = {
  query: string;
  variables?: TVariables;
  /** Cookie de session renvoyé par `signIn`. Sans cookie : requête anonyme. */
  cookie?: string;
};

/** Envoie une requête à la route GraphQL de l'application en mémoire. */
export async function sendGraphQL<
  TData,
  TVariables extends Record<string, unknown> = Record<string, unknown>,
>({
  query,
  variables,
  cookie,
}: SendGraphQLOptions<TVariables>): Promise<GraphQLResponse<TData>> {
  const testApp = await getTestApp();
  const response = await testApp.inject({
    method: "POST",
    url: "/graphql",
    headers: cookie ? { cookie } : {},
    payload: { query, variables },
  });

  const body = response.json<{
    data?: TData | null;
    errors?: GraphQLErrorPayload[];
  }>();
  return {
    statusCode: response.statusCode,
    ...(body.data !== undefined ? { data: body.data } : {}),
    ...(body.errors !== undefined ? { errors: body.errors } : {}),
  };
}
