import { isNull, sql } from "drizzle-orm";
import { salesTable } from "../../../db/schema/sales.js";

/** Montant d'une vente : prix de vente figé × quantité. */
export const saleLineAmountSql = sql<number>`${salesTable.unitPrice} * ${salesTable.quantity}`;

/**
 * Vente non annulée. À ajouter à toute agrégation de ventes : une vente
 * annulée ne compte dans aucun total (commande, réel, recettes, clôture).
 */
export const isSaleNotCancelled = isNull(salesTable.cancelledAt);
