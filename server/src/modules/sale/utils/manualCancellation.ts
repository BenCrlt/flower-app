import { eq } from "drizzle-orm";
import { Transaction } from "../../../db/index.js";
import { Order, ordersTable } from "../../../db/schema/orders.js";
import { lockActiveEdition } from "../../editions/utils/lockEdition.js";

export const HELLO_ASSO_CANCELLATION_ERROR =
  "Annulation manuelle interdite : une vente HelloAsso ne s'annule que depuis HelloAsso";

/**
 * Commande dont on annule à la main une ou toutes les ventes, après les
 * contrôles communs : commande existante, hors HelloAsso, sur une édition
 * active. Exécuté dans la transaction qui écrit l'annulation : l'édition est
 * verrouillée (FOR SHARE) pour qu'une clôture concurrente ne puisse pas
 * s'intercaler entre le contrôle et l'écriture.
 */
export async function getOrderToCancelByHand(
  tx: Transaction,
  orderId: number,
): Promise<Order> {
  const [order] = await tx
    .select()
    .from(ordersTable)
    .where(eq(ordersTable.id, orderId));
  if (!order) {
    throw new Error(`Commande introuvable : ${orderId}`);
  }

  if (order.helloAssoOrderId !== null) {
    throw new Error(HELLO_ASSO_CANCELLATION_ERROR);
  }

  await lockActiveEdition(
    tx,
    order.editionId,
    (edition) =>
      `Annulation impossible sur une édition clôturée : ${edition.name}`,
  );
  return order;
}
