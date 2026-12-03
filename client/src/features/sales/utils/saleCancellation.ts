/** Une vente annulée reste listée mais ne compte dans aucun total. */
export function isSaleCancelled(sale: { cancelledAt?: string | null }) {
  return Boolean(sale.cancelledAt);
}

/** Commande dont toutes les ventes sont annulées. */
export function isOrderCancelled(order: {
  sales: { cancelledAt?: string | null }[];
}) {
  return order.sales.length > 0 && order.sales.every(isSaleCancelled);
}
