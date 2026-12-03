import { and, inArray, sql } from "drizzle-orm";
import { salesTable } from "../../../db/schema/sales.js";
import { db } from "../../../index.js";
import { isSaleNotCancelled } from "./isSaleNotCancelled.js";
import { saleLineAmountSql } from "./saleLineAmountSql.js";

export async function loadTotalAmount(orderIds: number[]): Promise<number[]> {
  const totalAmountByOrderId = await db
    .select({
      orderId: salesTable.orderId,
      totalAmount: sql<number>`sum(${saleLineAmountSql})`,
    })
    .from(salesTable)
    .where(and(inArray(salesTable.orderId, orderIds), isSaleNotCancelled))
    .groupBy(salesTable.orderId)
    .execute()
    .then((results) =>
      results.reduce(
        (acc, row) => acc.set(row.orderId, row.totalAmount),
        new Map<number, number>(),
      ),
    );

  return orderIds.map((orderId) => totalAmountByOrderId.get(orderId) || 0);
}
