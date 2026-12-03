import { eq } from "drizzle-orm";
import z from "zod";
import { db } from "../../../db/index.js";
import { editionsTable } from "../../../db/schema/editions.js";
import { Order, ordersTable } from "../../../db/schema/orders.js";
import { Sale, salesTable } from "../../../db/schema/sales.js";
import { AppGraphQLContext, assertIsAdmin } from "../../graphql/context.js";
import { markSalesAsCancelled, Transaction } from "./markSalesAsCancelled.js";

export const cancelSaleInput = z.object({ saleId: z.number().min(1) });
export const cancelOrderInput = z.object({ orderId: z.number().min(1) });

const HELLO_ASSO_CANCELLATION_ERROR =
  "Annulation manuelle interdite : une vente HelloAsso ne s'annule que depuis HelloAsso";

/**
 * Contrôles d'une annulation manuelle, dans la transaction qui l'écrit :
 * l'édition est verrouillée (FOR SHARE) pour qu'une clôture concurrente ne
 * puisse pas s'intercaler entre le contrôle et l'écriture.
 */
async function assertOrderCanBeCancelledByHand(
  tx: Transaction,
  order: Order,
): Promise<void> {
  if (order.helloAssoOrderId !== null) {
    throw new Error(HELLO_ASSO_CANCELLATION_ERROR);
  }

  const [edition] = await tx
    .select()
    .from(editionsTable)
    .where(eq(editionsTable.id, order.editionId))
    .for("share");
  if (!edition?.active) {
    throw new Error(
      `Annulation impossible sur une édition clôturée : ${edition?.name}`,
    );
  }
}

async function findOrder(
  tx: Transaction,
  orderId: number,
): Promise<Order | undefined> {
  const [order] = await tx
    .select()
    .from(ordersTable)
    .where(eq(ordersTable.id, orderId));
  return order;
}

export async function cancelSale(
  { saleId }: z.infer<typeof cancelSaleInput>,
  context: AppGraphQLContext,
): Promise<Sale> {
  assertIsAdmin(context);

  return db.transaction(async (tx) => {
    const [sale] = await tx
      .select()
      .from(salesTable)
      .where(eq(salesTable.id, saleId));
    if (!sale) {
      throw new Error(`Vente introuvable : ${saleId}`);
    }
    if (sale.helloAssoSaleItemId !== null) {
      throw new Error(HELLO_ASSO_CANCELLATION_ERROR);
    }

    const order = await findOrder(tx, sale.orderId);
    await assertOrderCanBeCancelledByHand(tx, order!);

    const [cancelledSale] = await markSalesAsCancelled(tx, [sale.id], {
      cancelledById: context.authSession.user.id,
    });
    if (!cancelledSale) {
      throw new Error(`Vente déjà annulée : ${saleId}`);
    }
    return cancelledSale;
  });
}

/** Annuler une commande : annuler toutes ses ventes non encore annulées. */
export async function cancelOrder(
  { orderId }: z.infer<typeof cancelOrderInput>,
  context: AppGraphQLContext,
): Promise<Order> {
  assertIsAdmin(context);

  return db.transaction(async (tx) => {
    const order = await findOrder(tx, orderId);
    if (!order) {
      throw new Error(`Commande introuvable : ${orderId}`);
    }
    await assertOrderCanBeCancelledByHand(tx, order);

    const sales = await tx
      .select({ id: salesTable.id })
      .from(salesTable)
      .where(eq(salesTable.orderId, order.id));
    const cancelledSales = await markSalesAsCancelled(
      tx,
      sales.map((sale) => sale.id),
      { cancelledById: context.authSession.user.id },
    );
    if (cancelledSales.length === 0) {
      throw new Error(`Commande déjà annulée : ${orderId}`);
    }
    return order;
  });
}
