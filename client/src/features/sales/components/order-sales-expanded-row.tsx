import { RowPrice } from "@/components/Table/RowPrice";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/utils";
import { formatTimestampToLocaleString } from "@/utils/DateUtils";
import { formatPriceToEuros } from "@/utils/PriceUtils";
import { CancelSaleButton } from "./cancel-buttons";
import { SalesTableRow } from "./columns";

type Sale = SalesTableRow["sales"][number];

/** Mention d'une vente annulée : badge, date et auteur de l'annulation. */
function SaleCancellation({ sale }: { sale: Sale }) {
  if (!sale.cancelledAt) {
    return null;
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground no-underline">
      <Badge variant="destructive">Annulée</Badge>
      <span>
        le{" "}
        {formatTimestampToLocaleString(sale.cancelledAt, "d MMMM yyyy HH:mm")}
        {sale.cancelledByUsername ? ` par ${sale.cancelledByUsername}` : null}
      </span>
    </span>
  );
}

function SaleCancelAction({ row, sale }: { row: SalesTableRow; sale: Sale }) {
  if (!row.canCancel || sale.cancelledAt) {
    return null;
  }
  return (
    <CancelSaleButton saleId={sale.id} budgetLineName={sale.budgetLineName} />
  );
}

interface OrderSalesExpandedRowProps {
  row: SalesTableRow;
}

function SaleLineMobileCard({ row, sale }: { row: SalesTableRow; sale: Sale }) {
  return (
    <div
      className={cn(
        "rounded-md border bg-muted/20 p-3 text-sm",
        sale.cancelledAt && "opacity-60",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <p className={cn("font-medium", sale.cancelledAt && "line-through")}>
          {sale.budgetLineName}
        </p>
        <SaleCancelAction row={row} sale={sale} />
      </div>
      <SaleCancellation sale={sale} />
      {sale.categoryName ? (
        <Badge
          variant="outline"
          className="mt-1.5"
          style={
            sale.categoryColor ? { borderColor: sale.categoryColor } : undefined
          }
        >
          {sale.categoryName}
        </Badge>
      ) : null}
      <div className="mt-2 flex items-center justify-between gap-2">
        <span className="text-muted-foreground">
          {sale.quantity} × {formatPriceToEuros(sale.unitPrice)}
        </span>
        <RowPrice amount={sale.quantity * sale.unitPrice} />
      </div>
    </div>
  );
}

export function OrderSalesExpandedRow({ row }: OrderSalesExpandedRowProps) {
  const isMobile = useIsMobile();

  if (!row.sales.length) {
    return (
      <div className="px-2 py-3 text-sm text-muted-foreground">
        Aucun article sur cette commande.
      </div>
    );
  }

  if (isMobile) {
    return (
      <div className="flex flex-col gap-2">
        <p className="px-1 text-xs font-medium text-muted-foreground">
          {row.sales.length} article{row.sales.length > 1 ? "s" : ""}
        </p>
        {row.sales.map((sale) => (
          <SaleLineMobileCard key={sale.id} row={row} sale={sale} />
        ))}
      </div>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          Détails de la commande ({row.sales.length} article
          {row.sales.length > 1 ? "s" : ""})
        </CardTitle>
      </CardHeader>
      <CardContent>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-muted-foreground">
              <th className="px-3 py-2 text-left font-medium">Article</th>
              <th className="px-3 py-2 text-left font-medium">Catégorie</th>
              <th className="px-3 py-2 text-right font-medium">Qté</th>
              <th className="px-3 py-2 text-right font-medium">
                Prix unitaire
              </th>
              <th className="px-3 py-2 text-right font-medium">Sous-total</th>
              <th className="w-px px-3 py-2">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {row.sales.map((sale) => (
              <tr
                key={sale.id}
                className={cn(
                  "border-b last:border-b-0",
                  sale.cancelledAt && "bg-muted/40 text-muted-foreground",
                )}
              >
                <td className="px-3 py-2">
                  <div className="flex flex-col gap-1">
                    <span className={cn(sale.cancelledAt && "line-through")}>
                      {sale.budgetLineName}
                    </span>
                    <SaleCancellation sale={sale} />
                  </div>
                </td>
                <td className="px-3 py-2">
                  {sale.categoryName ? (
                    <Badge
                      variant="outline"
                      style={
                        sale.categoryColor
                          ? { borderColor: sale.categoryColor }
                          : undefined
                      }
                    >
                      {sale.categoryName}
                    </Badge>
                  ) : (
                    "-"
                  )}
                </td>
                <td className="px-3 py-2 text-right">{sale.quantity}</td>
                <td className="px-3 py-2 text-right">
                  <RowPrice amount={sale.unitPrice} />
                </td>
                <td
                  className={cn(
                    "px-3 py-2 text-right",
                    sale.cancelledAt && "line-through",
                  )}
                >
                  <RowPrice amount={sale.quantity * sale.unitPrice} />
                </td>
                <td className="px-3 py-2 text-right">
                  <SaleCancelAction row={row} sale={sale} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </CardContent>
    </Card>
  );
}
