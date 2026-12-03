import { eq } from "drizzle-orm";
import z from "zod";
import { db } from "../../../db/index.js";
import { Order } from "../../../db/schema/orders.js";
import { salesTable } from "../../../db/schema/sales.js";
import { AppGraphQLContext, assertIsAdmin } from "../../graphql/context.js";
import { getOrderToCancelByHand } from "./manualCancellation.js";
import { markSalesAsCancelled } from "./markSalesAsCancelled.js";

export const cancelOrderInput = z.object({ orderId: z.number().min(1) });

/** Annuler une commande : annuler toutes ses ventes non encore annulées. */
export async function cancelOrder(
  { orderId }: z.infer<typeof cancelOrderInput>,
  context: AppGraphQLContext,
): Promise<Order> {
  assertIsAdmin(context);

  return db.transaction(async (tx) => {
    const order = await getOrderToCancelByHand(tx, orderId);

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
