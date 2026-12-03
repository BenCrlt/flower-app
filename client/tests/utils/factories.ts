import {
  GetBudgetLinesQuery,
  GetEditionsQuery,
  GetOrderOriginQuery,
  LineType,
} from "@/generated/graphql";

type Edition = GetEditionsQuery["editions"][number];
type BudgetLine = GetBudgetLinesQuery["budgetLines"][number];
type OrderOrigin = NonNullable<GetOrderOriginQuery["orderOrigin"]>;
type CashRegisterProduct = OrderOrigin["budgetLines"][number];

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

export function anOrderOrigin(
  overrides: Partial<OrderOrigin> = {},
): OrderOrigin {
  return {
    id: 1,
    name: "Bar",
    isPhysical: true,
    budgetLines: [],
    ...overrides,
  };
}

/** A product sold at the cash register (an income budget line). */
export function aCashRegisterProduct(
  overrides: Partial<CashRegisterProduct> = {},
): CashRegisterProduct {
  return {
    id: 1,
    name: "Produit",
    estimatedUnitPrice: "0",
    isFreePrice: false,
    category: { id: 1, name: "Boissons", color: "#2563eb", isUsed: true },
    ...overrides,
  };
}
