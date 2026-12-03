import type { TypedDocumentNode } from "@graphql-typed-document-node/core";
import { print } from "graphql";

export const GQL_ENDPOINT = `${import.meta.env.VITE_API_URL ?? "http://localhost:3000"}/graphql`;

interface GQLFetchProps<TData, TVariables> {
  document: TypedDocumentNode<TData, TVariables>;
  variables?: TVariables;
  onComplete?: (data: TData) => void;
}

export async function gqlFetch<TData, TVariables>({
  document,
  variables,
  onComplete,
}: GQLFetchProps<TData, TVariables>): Promise<TData> {
  const res = await fetch(GQL_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({
      query: print(document),
      variables: variables ?? undefined,
    }),
  });

  const json = await res.json();

  if (json.errors) {
    throw new Error(json.errors[0].message);
  }

  if (onComplete) {
    onComplete(json.data);
  }

  return json.data;
}
