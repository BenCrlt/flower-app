import { sql } from "drizzle-orm";
import { salesTable } from "../../../db/schema/sales.js";

/** Montant d'une vente : prix de vente figé × quantité. */
export const saleLineAmountSql = sql<number>`${salesTable.unitPrice} * ${salesTable.quantity}`;
