import z from "zod";
import { helloAssoOrderSchema } from "../api/types.js";

type HelloAssoOrder = z.infer<typeof helloAssoOrderSchema>;
type HelloAssoItem = NonNullable<HelloAssoOrder["items"]>[number];

/**
 * États d'article (`ItemState`) d'un article qui n'est plus valide. HelloAsso
 * n'a pas d'état d'article « remboursé » : un remboursement se lit sur le
 * paiement, ou sur l'article passé `Canceled` lors d'un remboursement partiel.
 */
const CANCELLED_ITEM_STATES = new Set([
  "Canceled",
  "Refused",
  "Deleted",
  "Abandoned",
]);

/**
 * États de paiement (`PaymentState`) d'un paiement rendu ou annulé.
 * `Refunding` (remboursement en cours) n'en fait pas partie : il peut encore
 * échouer, et une vente annulée ne redevient jamais active.
 */
const CANCELLED_PAYMENT_STATES = new Set(["Refunded", "Canceled"]);

/**
 * Un article HelloAsso est annulé quand son état ne le rend plus valide, ou
 * quand tous les paiements qui le couvrent ont été remboursés ou annulés.
 * Sans lien explicite article → paiement, ce sont les paiements de la
 * commande qui comptent.
 */
export function isItemCancelled(
  order: HelloAssoOrder,
  item: HelloAssoItem,
): boolean {
  if (CANCELLED_ITEM_STATES.has(item.state)) {
    return true;
  }

  const orderPayments = order.payments ?? [];
  const coveringPaymentIds = new Set(
    (item.payments ?? []).map((payment) => payment.id),
  );
  const coveringPayments = coveringPaymentIds.size
    ? orderPayments.filter((payment) => coveringPaymentIds.has(payment.id))
    : orderPayments;

  return (
    coveringPayments.length > 0 &&
    coveringPayments.every((payment) =>
      CANCELLED_PAYMENT_STATES.has(payment.state),
    )
  );
}
