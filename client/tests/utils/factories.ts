import {
  GetBudgetLinesQuery,
  GetEditionsQuery,
  GetOrderOriginQuery,
  GetOrdersQuery,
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

type Order = GetOrdersQuery["orders"][number];
type OrderSale = Order["sales"][number];

/** A sale of an order, as listed on the Sales page (not cancelled). */
export function anOrderSale(overrides: Partial<OrderSale> = {}): OrderSale {
  return {
    id: 1,
    budgetLineId: 10,
    quantity: 1,
    unitPrice: "3.00",
    executedAt: "1781280000000",
    cancelledAt: null,
    cancelledBy: null,
    budgetLine: {
      id: 10,
      name: "Bière",
      estimatedUnitPrice: "3.00",
      category: { id: 1, name: "Boissons", color: "#2563eb" },
    },
    ...overrides,
  };
}

/** A cash register order, as listed on the Sales page. */
export function anOrder(overrides: Partial<Order> = {}): Order {
  return {
    id: 1,
    totalAmount: 3,
    executedAt: "1781280000000",
    payerFirstName: null,
    payerLastName: null,
    payerEmail: null,
    helloAssoOrderId: null,
    authorId: "user-2",
    originId: 1,
    origin: { id: 1, name: "Bar" },
    author: { id: "user-2", username: "benevole" },
    sales: [anOrderSale()],
    ...overrides,
  };
}
