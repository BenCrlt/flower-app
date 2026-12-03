import { describe, expect, it } from "vitest";
import { sendGraphQL } from "../utils/app.js";
import { signIn } from "../utils/auth.js";
import {
  createBudgetLine,
  createEdition,
  createOrder,
  createUser,
} from "../utils/factories.js";

const CANCEL_SALE = /* GraphQL */ `
  mutation CancelSale($saleId: Float!) {
    cancelSale(saleId: $saleId) {
      id
      cancelledAt
      cancelledBy {
        id
      }
    }
  }
`;

const ORDERS_AND_TOTALS = /* GraphQL */ `
  query OrdersAndTotals($editionId: Float!) {
    orders(editionId: $editionId) {
      id
      totalAmount
      sales {
        id
        cancelledAt
        cancelledBy {
          id
        }
      }
    }
    budgetLines(editionId: $editionId) {
      id
      realCost
    }
    edition(id: $editionId) {
      totalIncome
    }
  }
`;

type CancelledSale = {
  id: number;
  cancelledAt: string | null;
  cancelledBy: { id: string } | null;
};

type OrdersAndTotalsData = {
  orders: { id: number; totalAmount: number; sales: CancelledSale[] }[];
  budgetLines: { id: number; realCost: number | null }[];
  edition: { totalIncome: number };
};

async function readOrdersAndTotals(editionId: number, cookie: string) {
  const { data, errors } = await sendGraphQL<OrdersAndTotalsData>({
    query: ORDERS_AND_TOTALS,
    cookie,
    variables: { editionId },
  });
  expect(errors).toBeUndefined();
  return data!;
}

async function getSaleIds(orderId: number, cookie: string, editionId: number) {
  const { orders } = await readOrdersAndTotals(editionId, cookie);
  return orders.find((order) => order.id === orderId)!.sales.map((s) => s.id);
}

describe("Annulation d'une vente", () => {
  it("un administrateur annule une vente de caisse : elle reste visible avec la date et l'auteur de l'annulation, et ne compte plus dans aucun total", async () => {
    const edition = await createEdition();
    const biere = await createBudgetLine({ editionId: edition.id });
    const soft = await createBudgetLine({ editionId: edition.id });
    const order = await createOrder({
      editionId: edition.id,
      sales: [
        { budgetLineId: biere.id, quantity: 2, unitPrice: "3.00" },
        { budgetLineId: soft.id, quantity: 1, unitPrice: "2.50" },
      ],
    });
    const admin = await createUser({ role: "admin" });
    const cookie = await signIn(admin);
    const [biereSaleId, softSaleId] = await getSaleIds(
      order.id,
      cookie,
      edition.id,
    );

    const before = Date.now();
    const { data, errors } = await sendGraphQL<{
      cancelSale: CancelledSale;
    }>({ query: CANCEL_SALE, cookie, variables: { saleId: biereSaleId } });

    expect(errors).toBeUndefined();
    expect(data?.cancelSale.id).toBe(biereSaleId);
    expect(data?.cancelSale.cancelledBy).toEqual({ id: admin.id });
    // Les timestamps sont exposés en millisecondes depuis l'epoch (String).
    expect(Number(data!.cancelSale.cancelledAt)).toBeGreaterThanOrEqual(
      before - 1000,
    );

    const totals = await readOrdersAndTotals(edition.id, cookie);
    expect(totals.orders).toEqual([
      {
        id: order.id,
        totalAmount: 2.5,
        sales: expect.arrayContaining([
          {
            id: biereSaleId,
            cancelledAt: expect.any(String),
            cancelledBy: { id: admin.id },
          },
          { id: softSaleId, cancelledAt: null, cancelledBy: null },
        ]),
      },
    ]);
    expect(totals.budgetLines).toEqual(
      expect.arrayContaining([
        { id: biere.id, realCost: null },
        { id: soft.id, realCost: 2.5 },
      ]),
    );
    expect(totals.edition.totalIncome).toBe(2.5);
  });
});

const CANCEL_ORDER = /* GraphQL */ `
  mutation CancelOrder($orderId: Float!) {
    cancelOrder(orderId: $orderId) {
      id
      totalAmount
      sales {
        cancelledAt
        cancelledBy {
          id
        }
      }
    }
  }
`;

const CLOSE_EDITION = /* GraphQL */ `
  mutation CloseEdition($editionId: Float!) {
    closeEdition(
      editionId: $editionId
      nextEditionName: "Flower 2027"
      nextEditionStartDate: "2027-06-26T14:00:00.000Z"
      nextEditionEndDate: "2027-06-27T10:00:00.000Z"
    ) {
      openingBalance
    }
  }
`;

/** Commande de caisse de deux ventes (2 × 3,00 € et 1 × 2,50 €). */
async function createCashOrder() {
  const edition = await createEdition();
  const biere = await createBudgetLine({ editionId: edition.id });
  const soft = await createBudgetLine({ editionId: edition.id });
  const order = await createOrder({
    editionId: edition.id,
    sales: [
      { budgetLineId: biere.id, quantity: 2, unitPrice: "3.00" },
      { budgetLineId: soft.id, quantity: 1, unitPrice: "2.50" },
    ],
  });
  return { edition, biere, soft, order };
}

describe("Annulation d'une commande", () => {
  it("un administrateur annule une commande : toutes ses ventes sont annulées et elle ne compte plus", async () => {
    const { edition, biere, soft, order } = await createCashOrder();
    const admin = await createUser({ role: "admin" });
    const cookie = await signIn(admin);

    const { data, errors } = await sendGraphQL<{
      cancelOrder: {
        id: number;
        totalAmount: number;
        sales: Omit<CancelledSale, "id">[];
      };
    }>({ query: CANCEL_ORDER, cookie, variables: { orderId: order.id } });

    expect(errors).toBeUndefined();
    expect(data?.cancelOrder).toEqual({
      id: order.id,
      totalAmount: 0,
      sales: [
        { cancelledAt: expect.any(String), cancelledBy: { id: admin.id } },
        { cancelledAt: expect.any(String), cancelledBy: { id: admin.id } },
      ],
    });

    const totals = await readOrdersAndTotals(edition.id, cookie);
    expect(totals.budgetLines).toEqual(
      expect.arrayContaining([
        { id: biere.id, realCost: null },
        { id: soft.id, realCost: null },
      ]),
    );
    expect(totals.edition.totalIncome).toBe(0);
  });

  it("annule seulement les ventes restantes d'une commande en partie annulée, sans changer la première annulation", async () => {
    const { edition, order } = await createCashOrder();
    const firstAdmin = await createUser({ role: "admin" });
    const firstCookie = await signIn(firstAdmin);
    const [biereSaleId] = await getSaleIds(order.id, firstCookie, edition.id);
    const first = await sendGraphQL<{ cancelSale: CancelledSale }>({
      query: CANCEL_SALE,
      cookie: firstCookie,
      variables: { saleId: biereSaleId },
    });
    expect(first.errors).toBeUndefined();

    const secondCookie = await signIn(await createUser({ role: "admin" }));
    const { errors } = await sendGraphQL({
      query: CANCEL_ORDER,
      cookie: secondCookie,
      variables: { orderId: order.id },
    });
    expect(errors).toBeUndefined();

    const totals = await readOrdersAndTotals(edition.id, secondCookie);
    const biereSale = totals.orders[0]!.sales.find(
      (sale) => sale.id === biereSaleId,
    );
    expect(biereSale).toEqual({
      id: biereSaleId,
      cancelledAt: first.data!.cancelSale.cancelledAt,
      cancelledBy: { id: firstAdmin.id },
    });
    expect(totals.edition.totalIncome).toBe(0);
  });
});

describe("Refus d'annulation", () => {
  it("refuse l'annulation d'une vente et d'une commande à un utilisateur qui n'est pas administrateur", async () => {
    const { edition, order } = await createCashOrder();
    const cookie = await signIn(await createUser({ role: "user" }));
    const [saleId] = await getSaleIds(order.id, cookie, edition.id);

    const saleCancellation = await sendGraphQL({
      query: CANCEL_SALE,
      cookie,
      variables: { saleId },
    });
    const orderCancellation = await sendGraphQL({
      query: CANCEL_ORDER,
      cookie,
      variables: { orderId: order.id },
    });

    expect(saleCancellation.errors?.[0]?.message).toBe(
      "Action réservée aux administrateurs",
    );
    expect(orderCancellation.errors?.[0]?.message).toBe(
      "Action réservée aux administrateurs",
    );
    const totals = await readOrdersAndTotals(edition.id, cookie);
    expect(totals.orders[0]!.sales.map((sale) => sale.cancelledAt)).toEqual([
      null,
      null,
    ]);
    expect(totals.edition.totalIncome).toBe(8.5);
  });

  it("refuse d'annuler à la main une vente ou une commande HelloAsso", async () => {
    const edition = await createEdition();
    const pass = await createBudgetLine({ editionId: edition.id });
    const order = await createOrder({
      editionId: edition.id,
      helloAssoOrderId: 1001,
      sales: [
        {
          budgetLineId: pass.id,
          quantity: 1,
          unitPrice: "25.00",
          helloAssoSaleItemId: 2001,
        },
      ],
    });
    const cookie = await signIn(await createUser({ role: "admin" }));
    const [saleId] = await getSaleIds(order.id, cookie, edition.id);

    const saleCancellation = await sendGraphQL({
      query: CANCEL_SALE,
      cookie,
      variables: { saleId },
    });
    const orderCancellation = await sendGraphQL({
      query: CANCEL_ORDER,
      cookie,
      variables: { orderId: order.id },
    });

    const refusal =
      "Annulation manuelle interdite : une vente HelloAsso ne s'annule que depuis HelloAsso";
    expect(saleCancellation.errors?.[0]?.message).toBe(refusal);
    expect(orderCancellation.errors?.[0]?.message).toBe(refusal);
    const totals = await readOrdersAndTotals(edition.id, cookie);
    expect(totals.edition.totalIncome).toBe(25);
  });

  it("refuse d'annuler une vente ou une commande d'une édition clôturée", async () => {
    const { edition, order } = await createCashOrder();
    const cookie = await signIn(await createUser({ role: "admin" }));
    const [saleId] = await getSaleIds(order.id, cookie, edition.id);
    const closing = await sendGraphQL({
      query: CLOSE_EDITION,
      cookie,
      variables: { editionId: edition.id },
    });
    expect(closing.errors).toBeUndefined();

    const saleCancellation = await sendGraphQL({
      query: CANCEL_SALE,
      cookie,
      variables: { saleId },
    });
    const orderCancellation = await sendGraphQL({
      query: CANCEL_ORDER,
      cookie,
      variables: { orderId: order.id },
    });

    const refusal = `Annulation impossible sur une édition clôturée : ${edition.name}`;
    expect(saleCancellation.errors?.[0]?.message).toBe(refusal);
    expect(orderCancellation.errors?.[0]?.message).toBe(refusal);
    const totals = await readOrdersAndTotals(edition.id, cookie);
    expect(totals.edition.totalIncome).toBe(8.5);
  });

  it("refuse d'annuler une vente déjà annulée, qui n'est jamais comptée deux fois", async () => {
    const { edition, order } = await createCashOrder();
    const cookie = await signIn(await createUser({ role: "admin" }));
    const [saleId] = await getSaleIds(order.id, cookie, edition.id);
    const first = await sendGraphQL({
      query: CANCEL_SALE,
      cookie,
      variables: { saleId },
    });
    expect(first.errors).toBeUndefined();

    const second = await sendGraphQL({
      query: CANCEL_SALE,
      cookie,
      variables: { saleId },
    });

    expect(second.errors?.[0]?.message).toBe(`Vente déjà annulée : ${saleId}`);
    const totals = await readOrdersAndTotals(edition.id, cookie);
    expect(totals.orders[0]!.totalAmount).toBe(2.5);
    expect(totals.edition.totalIncome).toBe(2.5);
  });

  it("refuse d'annuler une commande dont toutes les ventes sont déjà annulées", async () => {
    const { edition, order } = await createCashOrder();
    const cookie = await signIn(await createUser({ role: "admin" }));
    const first = await sendGraphQL({
      query: CANCEL_ORDER,
      cookie,
      variables: { orderId: order.id },
    });
    expect(first.errors).toBeUndefined();

    const second = await sendGraphQL({
      query: CANCEL_ORDER,
      cookie,
      variables: { orderId: order.id },
    });

    expect(second.errors?.[0]?.message).toBe(
      `Commande déjà annulée : ${order.id}`,
    );
    const totals = await readOrdersAndTotals(edition.id, cookie);
    expect(totals.edition.totalIncome).toBe(0);
  });
});

describe("Vente annulée et clôture", () => {
  it("exclut les ventes annulées du solde de clôture", async () => {
    const { edition, order } = await createCashOrder();
    const cookie = await signIn(await createUser({ role: "admin" }));
    const [biereSaleId] = await getSaleIds(order.id, cookie, edition.id);
    const cancellation = await sendGraphQL({
      query: CANCEL_SALE,
      cookie,
      variables: { saleId: biereSaleId },
    });
    expect(cancellation.errors).toBeUndefined();

    const { data, errors } = await sendGraphQL<{
      closeEdition: { openingBalance: number };
    }>({ query: CLOSE_EDITION, cookie, variables: { editionId: edition.id } });

    expect(errors).toBeUndefined();
    expect(data?.closeEdition.openingBalance).toBe(2.5);
  });
});
