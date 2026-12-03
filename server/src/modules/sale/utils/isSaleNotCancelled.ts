import { isNull } from "drizzle-orm";
import { salesTable } from "../../../db/schema/sales.js";

/**
 * Vente non annulée. À ajouter à toute agrégation de ventes : une vente
 * annulée ne compte dans aucun total (commande, réel, recettes, clôture).
 */
export const isSaleNotCancelled = isNull(salesTable.cancelledAt);
