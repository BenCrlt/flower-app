import {
  CancelOrderDocument,
  CancelOrderMutationVariables,
  CancelSaleDocument,
  CancelSaleMutationVariables,
} from "@/generated/graphql";
import { gqlFetch } from "@/lib/gqlFetch";
import { useMutation, useQueryClient } from "@tanstack/react-query";

interface CancelMutationCallbacks {
  onSuccess?: () => void;
  onError?: (error: Error) => void;
}

/**
 * Mutation d'annulation. Une vente annulée ne compte plus dans aucun total
 * (commandes, réel, recettes de l'édition) : toutes les requêtes en cache
 * sont rafraîchies.
 */
function useCancelMutation<TVariables>(
  mutationKey: string,
  mutationFn: (variables: TVariables) => Promise<unknown>,
  { onSuccess, onError }: CancelMutationCallbacks,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: [mutationKey],
    mutationFn,
    onSuccess: () => {
      queryClient.invalidateQueries();
      onSuccess?.();
    },
    onError,
  });
}

export function useCancelSaleMutation(callbacks: CancelMutationCallbacks = {}) {
  return useCancelMutation(
    "cancelSale",
    (variables: CancelSaleMutationVariables) =>
      gqlFetch({ document: CancelSaleDocument, variables }),
    callbacks,
  );
}

export function useCancelOrderMutation(
  callbacks: CancelMutationCallbacks = {},
) {
  return useCancelMutation(
    "cancelOrder",
    (variables: CancelOrderMutationVariables) =>
      gqlFetch({ document: CancelOrderDocument, variables }),
    callbacks,
  );
}
