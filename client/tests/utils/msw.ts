import { GQL_ENDPOINT } from "@/lib/gqlFetch";
import type { TypedDocumentNode } from "@graphql-typed-document-node/core";
import { HttpResponse } from "msw";
import { graphql } from "msw/graphql";
import { setupServer } from "msw/node";

export const server = setupServer();

const api = graphql.link(GQL_ENDPOINT);

/**
 * Defines, for the current test, the data returned by a GraphQL query sent
 * to the API. Pass a function to answer according to the query variables.
 */
export function mockGraphQLQuery<
  TData extends Record<string, unknown>,
  TVariables extends Record<string, unknown>,
>(
  document: TypedDocumentNode<TData, TVariables>,
  data: TData | ((variables: TVariables) => TData),
) {
  server.use(
    api.query<TData, TVariables>(document, ({ variables }) =>
      HttpResponse.json({
        data: typeof data === "function" ? data(variables) : data,
      }),
    ),
  );
}

/**
 * Defines, for the current test, the data returned by a GraphQL mutation.
 * The function receives the variables sent by the screen.
 */
export function mockGraphQLMutation<
  TData extends Record<string, unknown>,
  TVariables extends Record<string, unknown>,
>(
  document: TypedDocumentNode<TData, TVariables>,
  resolve: (variables: TVariables) => TData,
) {
  server.use(
    api.mutation<TData, TVariables>(document, ({ variables }) =>
      HttpResponse.json({ data: resolve(variables) }),
    ),
  );
}

/** Makes the API reject a GraphQL mutation with the given error message. */
export function mockGraphQLMutationError<
  TData extends Record<string, unknown>,
  TVariables extends Record<string, unknown>,
>(document: TypedDocumentNode<TData, TVariables>, message: string) {
  server.use(
    api.mutation<TData, TVariables>(document, () =>
      HttpResponse.json({ errors: [{ message }] }),
    ),
  );
}
