import { eq } from "drizzle-orm";
import z from "zod";
import { db } from "../../../db/index.js";
import { Sale, salesTable } from "../../../db/schema/sales.js";
import { AppGraphQLContext, assertIsAdmin } from "../../graphql/context.js";
import {
  getOrderToCancelByHand,
  HELLO_ASSO_CANCELLATION_ERROR,
} from "./manualCancellation.js";
import { markSalesAsCancelled } from "./markSalesAsCancelled.js";

export const cancelSaleInput = z.object({ saleId: z.number().min(1) });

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

    await getOrderToCancelByHand(tx, sale.orderId);

    const [cancelledSale] = await markSalesAsCancelled(tx, [sale.id], {
      cancelledById: context.authSession.user.id,
    });
    if (!cancelledSale) {
      throw new Error(`Vente déjà annulée : ${saleId}`);
    }
    return cancelledSale;
  });
}
