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
 * Une vente annulée ne compte plus dans aucun total (commandes, réel, recettes
 * de l'édition) : toutes les requêtes en cache sont rafraîchies.
 */
function useInvalidateAllQueries() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries();
}

export function useCancelSaleMutation({
  onSuccess,
  onError,
}: CancelMutationCallbacks = {}) {
  const invalidateAllQueries = useInvalidateAllQueries();
  return useMutation({
    mutationKey: ["cancelSale"],
    mutationFn: (variables: CancelSaleMutationVariables) =>
      gqlFetch({ document: CancelSaleDocument, variables }),
    onSuccess: () => {
      invalidateAllQueries();
      onSuccess?.();
    },
    onError,
  });
}

export function useCancelOrderMutation({
  onSuccess,
  onError,
}: CancelMutationCallbacks = {}) {
  const invalidateAllQueries = useInvalidateAllQueries();
  return useMutation({
    mutationKey: ["cancelOrder"],
    mutationFn: (variables: CancelOrderMutationVariables) =>
      gqlFetch({ document: CancelOrderDocument, variables }),
    onSuccess: () => {
      invalidateAllQueries();
      onSuccess?.();
    },
    onError,
  });
}
