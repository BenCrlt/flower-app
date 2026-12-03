import { CategoryBadge } from "@/components/CategoryBadge";
import { RowPrice } from "@/components/Table/RowPrice";
import { SortableHeader } from "@/components/Table/SortableHeader";
import { BudgetCategoriesItem, LineType } from "@/generated/graphql";
import { ColumnDef } from "@tanstack/react-table";
import { getEstimatedAmount, getGap } from "../utils";
import { BudgetGapCell } from "./budget-gap-cell";
import { BudgetLineActionsCell } from "./budget-line-actions-cell";
import { GapCellHeader } from "./gap-cell-header";

export interface BudgetTableRow {
  id: number;
  name: string;
  estimatedUnitPrice: number;
  estimatedQuantity: number;
  description: string;
  categoryName: string;
  categoryColor: string;
  budgetCategoryId: number;
  realCost: number | null;
  helloAssoProductId: number | null;
  lineType: LineType;
  isFreePrice: boolean;
  salesCount: number | null;
}

interface GetBudgetLineColumnsProps {
  onDelete: (id: number) => void;
  allCategories?: BudgetCategoriesItem[];
  showGapInPercent: boolean;
  onToggleGapInPercent: () => void;
}

export function getColumns({
  onDelete,
  allCategories,
  showGapInPercent,
  onToggleGapInPercent,
}: GetBudgetLineColumnsProps): ColumnDef<BudgetTableRow>[] {
  return [
    {
      header: ({ column }) => <SortableHeader column={column} title="Nom" />,
      accessorKey: "name",
      meta: { className: "w-px whitespace-nowrap" },
    },
    {
      meta: { className: "w-px whitespace-nowrap" },
      header: ({ column }) => (
        <SortableHeader column={column} title="Catégorie" />
      ),
      accessorKey: "categoryName",
      filterFn: (row, columnId, filterValue: string[]) => {
        if (!filterValue.length) return true;
        return filterValue.includes(row.getValue(columnId));
      },
      cell: ({ row }) => (
        <CategoryBadge
          name={row.original.categoryName}
          color={row.original.categoryColor}
        />
      ),
    },
    {
      header: "Description",
      accessorKey: "description",
      meta: { className: "max-w-48" },
      cell: ({ getValue }) => (
        <span className="block truncate" title={getValue<string>()}>
          {getValue<string>()}
        </span>
      ),
    },
    {
      id: "estimatedCost",
      meta: { className: "w-px whitespace-nowrap" },
      header: ({ column }) => (
        <SortableHeader
          column={column}
          title="Estimé"
          className="justify-end"
        />
      ),
      accessorFn: getEstimatedAmount,
      cell: ({ row }) => <RowPrice amount={getEstimatedAmount(row.original)} />,
    },
    {
      id: "actualCost",
      meta: { className: "w-px whitespace-nowrap" },
      header: ({ column }) => (
        <SortableHeader column={column} title="Réel" className="justify-end" />
      ),
      accessorFn: (row) => row.realCost,
      cell: ({ row }) => <RowPrice amount={row.original.realCost} />,
    },
    {
      id: "gap",
      meta: { className: "w-px whitespace-nowrap" },
      header: ({ column }) => (
        <GapCellHeader
          column={column}
          onToggleGapInPercent={onToggleGapInPercent}
          showGapInPercent={showGapInPercent}
        />
      ),
      accessorFn: (row) => getGap(row.realCost, getEstimatedAmount(row)),
      cell: ({ row }) => (
        <BudgetGapCell
          lineType={row.original.lineType}
          estimatedAmount={getEstimatedAmount(row.original)}
          realAmount={row.original.realCost}
          inPercent={showGapInPercent}
        />
      ),
    },
    {
      id: "actions",
      meta: { className: "w-px whitespace-nowrap" },
      cell: ({ row }) => (
        <BudgetLineActionsCell
          row={row}
          onDelete={onDelete}
          allCategories={allCategories}
        />
      ),
    },
  ];
}
