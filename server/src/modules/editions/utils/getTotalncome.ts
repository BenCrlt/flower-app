import { and, eq, inArray, sql } from "drizzle-orm";
import { db, Transaction } from "../../../db/index.js";
import { budgetLinesTable } from "../../../db/schema/budget-lines.js";
import { salesTable } from "../../../db/schema/sales.js";
import { isSaleNotCancelled } from "../../sale/utils/isSaleNotCancelled.js";
import { saleLineAmountSql } from "../../sale/utils/saleLineAmountSql.js";

/** `executor` : une transaction pour lire les recettes sous ses verrous. */
export const loadTotalIncome = async (
  editionIds: number[],
  executor: typeof db | Transaction = db,
) => {
  const totalIncomeByEditionId = await executor
    .select({
      editionId: budgetLinesTable.editionId,
      total: sql<number>`sum(${saleLineAmountSql})`,
    })
    .from(budgetLinesTable)
    .innerJoin(salesTable, eq(budgetLinesTable.id, salesTable.budgetLineId))
    .where(
      and(inArray(budgetLinesTable.editionId, editionIds), isSaleNotCancelled),
    )
    .groupBy(budgetLinesTable.editionId)
    .execute()
    .then((results) => {
      return results.reduce((acc, row) => {
        acc.set(row.editionId, row.total);
        return acc;
      }, new Map<number, number>());
    });
  return editionIds.map(
    (editionId) => totalIncomeByEditionId.get(editionId) ?? 0,
  );
};
