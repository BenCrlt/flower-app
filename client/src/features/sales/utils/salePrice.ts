/** Montant d'une vente : prix de vente figé × quantité. */
export function getSaleLineTotal(sale: {
  quantity: number;
  unitPrice: string;
}): number {
  return sale.quantity * Number(sale.unitPrice);
}
