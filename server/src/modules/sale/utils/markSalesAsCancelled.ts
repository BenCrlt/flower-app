import { and, inArray, isNull } from "drizzle-orm";
import { db } from "../../../db/index.js";
import { Sale, salesTable } from "../../../db/schema/sales.js";

export type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

export type SaleCancellation = {
  /** Auteur de l'annulation : `null` pour une annulation venue de HelloAsso. */
  cancelledById: string | null;
  cancelledAt?: Date;
};

/**
 * Fait passer des ventes en ventes annulées. Une vente déjà annulée n'est
 * pas modifiée (ni date, ni auteur) : une annulation est définitive et ne
 * compte jamais deux fois. Renvoie uniquement les ventes annulées par cet
 * appel. Les règles métier (rôle, HelloAsso, édition clôturée) sont à la
 * charge de l'appelant.
 */
export async function markSalesAsCancelled(
  tx: Transaction | typeof db,
  saleIds: number[],
  { cancelledById, cancelledAt = new Date() }: SaleCancellation,
): Promise<Sale[]> {
  if (saleIds.length === 0) {
    return [];
  }

  return tx
    .update(salesTable)
    .set({ cancelledAt, cancelledById })
    .where(and(inArray(salesTable.id, saleIds), isNull(salesTable.cancelledAt)))
    .returning();
}
