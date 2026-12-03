import {
  GetBudgetLinesQuery,
  GetEditionsQuery,
  LineType,
} from "@/generated/graphql";

type Edition = GetEditionsQuery["editions"][number];
type BudgetLine = GetBudgetLinesQuery["budgetLines"][number];

export function anEdition(overrides: Partial<Edition> = {}): Edition {
  return {
    id: 1,
    name: "Flower 2026",
    active: true,
    startDate: "2026-06-12",
    endDate: "2026-06-14",
    openingBalance: 0,
    ...overrides,
  };
}

export function aBudgetLine(overrides: Partial<BudgetLine> = {}): BudgetLine {
  return {
    id: 1,
    name: "Ligne budgétaire",
    description: null,
    estimatedQuantity: 1,
    estimatedUnitPrice: "0",
    isFreePrice: false,
    realCost: 0,
    salesCount: 0,
    lineType: LineType.Income,
    helloAssoProductId: null,
    category: null,
    ...overrides,
  };
}
