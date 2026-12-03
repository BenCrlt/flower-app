import { and, eq, inArray, sql } from "drizzle-orm";
import { db, Transaction } from "../../../db/index.js";
import { invoicesTable, paymentsTable } from "../../../db/schema/index.js";

/** `executor` : une transaction pour lire les dépenses sous ses verrous. */
export async function getTotalExpense(
  editionIds: number[],
  executor: typeof db | Transaction = db,
): Promise<number[]> {
  const totalExpenseByEditionId = await executor
    .select({
      editionId: invoicesTable.editionId,
      total: sql<number>`sum(${paymentsTable.quantity} * ${paymentsTable.unitPrice})`,
    })
    .from(invoicesTable)
    .where(
      and(
        inArray(invoicesTable.editionId, editionIds),
        eq(invoicesTable.status, "PAID"),
      ),
    )
    .innerJoin(paymentsTable, eq(paymentsTable.invoiceId, invoicesTable.id))
    .groupBy(invoicesTable.editionId)
    .then((results) =>
      results.reduce(
        (acc, row) => acc.set(row.editionId, row.total),
        new Map<number, number>(),
      ),
    );

  return editionIds.map(
    (editionId) => totalExpenseByEditionId.get(editionId) || 0,
  );
}
