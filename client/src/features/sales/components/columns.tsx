import { RowPrice } from "@/components/Table/RowPrice";
import { SortableHeader } from "@/components/Table/SortableHeader";
import { Badge } from "@/components/ui/badge";
import { formatTimestampToLocaleString } from "@/utils/DateUtils";
import { ColumnDef } from "@tanstack/react-table";
import { CancelOrderButton } from "./cancel-buttons";
import { ExtraInfosCell } from "./extra-infos-cell";

export interface SalesTableRow {
  id: number;
  totalAmount: number;
  executedAt: string;
  payerFirstName: string | null;
  payerLastName: string | null;
  payerEmail: string | null;
  helloAssoOrderId: number | null;
  originName: string;
  authorUsername: string | null;
  /** Annulation manuelle possible (administrateur, caisse, édition active). */
  canCancel: boolean;
  /** Toutes les ventes de la commande sont annulées. */
  isCancelled: boolean;
  sales: {
    id: number;
    budgetLineId: number;
    quantity: number;
    budgetLineName: string;
    unitPrice: number;
    categoryName: string | null;
    categoryColor: string | null;
    cancelledAt: string | null;
    cancelledByUsername: string | null;
  }[];
}

export function getColumns(): ColumnDef<SalesTableRow>[] {
  return [
    {
      accessorKey: "originName",
      meta: { className: "w-px whitespace-nowrap" },
      header: ({ column }) => (
        <SortableHeader column={column} title="Origine" />
      ),
      cell: ({ row }) => <Badge>{row.original.originName}</Badge>,
    },
    {
      header: ({ column }) => (
        <SortableHeader column={column} title="Exécuté le" />
      ),
      accessorKey: "executedAt",
      meta: { className: "w-px whitespace-nowrap" },
      cell: ({ row }) => (
        <div className="flex flex-col gap-1">
          <span className="font-medium">
            {formatTimestampToLocaleString(
              row.original.executedAt,
              "dd MMMM yyyy",
            )}
          </span>
          <span className="text-sm text-gray-500">
            {formatTimestampToLocaleString(row.original.executedAt, "HH:mm")}
          </span>
        </div>
      ),
    },
    {
      header: "Auteur",
      accessorKey: "authorUsername",
      cell: ({ row }) => (
        <span className="font-medium">
          {row.original.authorUsername ?? "-"}
        </span>
      ),
    },
    {
      header: "Données complémentaires",
      cell: ({ row }) => <ExtraInfosCell row={row.original} />,
    },
    {
      accessorKey: "totalAmount",
      header: ({ column }) => (
        <SortableHeader
          column={column}
          title="Montant total"
          className="justify-end"
        />
      ),
      meta: { className: "w-px whitespace-nowrap" },
      cell: ({ row }) => (
        <div className="flex items-center justify-end gap-2">
          {row.original.isCancelled ? (
            <Badge variant="destructive">Annulée</Badge>
          ) : null}
          <RowPrice amount={row.original.totalAmount} />
        </div>
      ),
    },
    {
      id: "actions",
      meta: { className: "w-px whitespace-nowrap" },
      cell: ({ row }) =>
        row.original.canCancel && !row.original.isCancelled ? (
          <CancelOrderButton orderId={row.original.id} />
        ) : null,
    },
  ];
}
