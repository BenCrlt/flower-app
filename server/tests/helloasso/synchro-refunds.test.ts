import { afterEach, describe, expect, it, vi } from "vitest";
import { sendGraphQL } from "../utils/app.js";
import { signIn } from "../utils/auth.js";
import {
  createBudgetLine,
  createEdition,
  createHelloAssoConfig,
  createUser,
} from "../utils/factories.js";
import { fakeHelloAsso } from "./fake-helloasso.js";
import {
  canceledOrder,
  canceledVersionOf,
  FORM_SLUG,
  paidOrder,
  partiallyRefundedOrder,
  partiallyRefundedVersionOf,
  refundedOrder,
  refundedVersionOf,
  secondPaidOrder,
  TIER_PASS_SAMEDI,
  TIER_PASS_WEEKEND,
} from "./fixtures/orders.js";

const SYNCHRO_SALES = /* GraphQL */ `
  mutation SynchroSales(
    $helloAssoConfigId: Float!
    $from: String!
    $to: String!
  ) {
    synchroSales(helloAssoConfigId: $helloAssoConfigId, from: $from, to: $to) {
      id
    }
  }
`;

const ORDERS = /* GraphQL */ `
  query Orders($editionId: Float!) {
    orders(editionId: $editionId) {
      helloAssoOrderId
      sales {
        helloAssoSaleItemId
        cancelledAt
        cancelledById
      }
    }
  }
`;

const BUDGET_LINES = /* GraphQL */ `
  query BudgetLines($editionId: Float!) {
    budgetLines(editionId: $editionId) {
      name
      realCost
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
      id
    }
  }
`;

type Sale = {
  helloAssoSaleItemId: number | null;
  cancelledAt: string | null;
  cancelledById: string | null;
};

type OrdersData = {
  orders: { helloAssoOrderId: number | null; sales: Sale[] }[];
};

const MAY_2026 = { from: "2026-05-01", to: "2026-06-01" };

async function setUpFestival() {
  const edition = await createEdition();
  await createBudgetLine({
    editionId: edition.id,
    name: "Pass samedi",
    helloAssoProductId: TIER_PASS_SAMEDI,
  });
  await createBudgetLine({
    editionId: edition.id,
    name: "Pass week-end",
    helloAssoProductId: TIER_PASS_WEEKEND,
  });
  const config = await createHelloAssoConfig({
    editionId: edition.id,
    formSlug: FORM_SLUG,
  });
  const cookie = await signIn(await createUser());

  async function synchronize() {
    const response = await sendGraphQL<{ synchroSales: { id: number }[] }>({
      query: SYNCHRO_SALES,
      cookie,
      variables: { helloAssoConfigId: config.id, ...MAY_2026 },
    });
    expect(response.errors).toBeUndefined();
    return response.data!.synchroSales;
  }

  /** Ventes de la commande HelloAsso `helloAssoOrderId`, par article. */
  async function getSales(helloAssoOrderId: number) {
    const { data, errors } = await sendGraphQL<OrdersData>({
      query: ORDERS,
      cookie,
      variables: { editionId: edition.id },
    });
    expect(errors).toBeUndefined();
    const order = data!.orders.find(
      (candidate) => candidate.helloAssoOrderId === helloAssoOrderId,
    );
    return new Map(
      (order?.sales ?? []).map((sale) => [sale.helloAssoSaleItemId, sale]),
    );
  }

  async function getRealCosts() {
    const { data, errors } = await sendGraphQL<{
      budgetLines: { name: string; realCost: number | null }[];
    }>({ query: BUDGET_LINES, cookie, variables: { editionId: edition.id } });
    expect(errors).toBeUndefined();
    return Object.fromEntries(
      data!.budgetLines.map(({ name, realCost }) => [name, realCost ?? 0]),
    );
  }

  async function closeEdition() {
    const { errors } = await sendGraphQL({
      query: CLOSE_EDITION,
      cookie,
      variables: { editionId: edition.id },
    });
    expect(errors).toBeUndefined();
  }

  return { synchronize, getSales, getRealCosts, closeEdition };
}

const cancelledByHelloAsso = {
  cancelledAt: expect.any(String),
  cancelledById: null,
};
const active = { cancelledAt: null, cancelledById: null };

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Synchronisation HelloAsso : remboursements et annulations", () => {
  it("annule toutes les ventes d'une commande importée puis remboursée", async () => {
    const { synchronize, getSales, getRealCosts } = await setUpFestival();
    fakeHelloAsso({ orders: [paidOrder] });
    await synchronize();

    fakeHelloAsso({ orders: [refundedVersionOf(paidOrder)] });
    await synchronize();

    const sales = await getSales(paidOrder.id);
    expect(sales.get(paidOrder.items[0]!.id)).toMatchObject(
      cancelledByHelloAsso,
    );
    expect(sales.get(paidOrder.items[1]!.id)).toMatchObject(
      cancelledByHelloAsso,
    );
    expect(await getRealCosts()).toEqual({
      "Pass samedi": 0,
      "Pass week-end": 0,
    });
  });

  it("annule toutes les ventes d'une commande importée puis annulée", async () => {
    const { synchronize, getSales } = await setUpFestival();
    fakeHelloAsso({ orders: [paidOrder] });
    await synchronize();

    fakeHelloAsso({ orders: [canceledVersionOf(paidOrder)] });
    await synchronize();

    const sales = await getSales(paidOrder.id);
    expect([...sales.values()]).toEqual([
      expect.objectContaining(cancelledByHelloAsso),
      expect.objectContaining(cancelledByHelloAsso),
    ]);
  });

  it("n'annule que les ventes des articles remboursés lors d'un remboursement partiel", async () => {
    const { synchronize, getSales, getRealCosts } = await setUpFestival();
    const [passSamedi, passWeekend] = paidOrder.items;
    fakeHelloAsso({ orders: [paidOrder] });
    await synchronize();

    fakeHelloAsso({
      orders: [partiallyRefundedVersionOf(paidOrder, [passSamedi!.id])],
    });
    await synchronize();

    const sales = await getSales(paidOrder.id);
    expect(sales.get(passSamedi!.id)).toMatchObject(cancelledByHelloAsso);
    expect(sales.get(passWeekend!.id)).toMatchObject(active);
    expect(await getRealCosts()).toEqual({
      "Pass samedi": 0,
      "Pass week-end": 40,
    });
  });

  it("importe une commande déjà remboursée avec des ventes annulées", async () => {
    const { synchronize, getSales } = await setUpFestival();
    fakeHelloAsso({ orders: [refundedOrder, canceledOrder] });

    await synchronize();

    const refundedSales = await getSales(refundedOrder.id);
    expect([...refundedSales.values()]).toEqual([
      expect.objectContaining(cancelledByHelloAsso),
      expect.objectContaining(cancelledByHelloAsso),
    ]);
    const canceledSales = await getSales(canceledOrder.id);
    expect([...canceledSales.values()]).toEqual([
      expect.objectContaining(cancelledByHelloAsso),
    ]);
  });

  it("importe une commande déjà partiellement remboursée avec la seule vente remboursée annulée", async () => {
    const { synchronize, getSales } = await setUpFestival();
    const [passSamedi, passWeekend] = partiallyRefundedOrder.items;
    fakeHelloAsso({ orders: [partiallyRefundedOrder] });

    await synchronize();

    const sales = await getSales(partiallyRefundedOrder.id);
    expect(sales.get(passSamedi!.id)).toMatchObject(cancelledByHelloAsso);
    expect(sales.get(passWeekend!.id)).toMatchObject(active);
  });

  it("ne réactive jamais une vente annulée, ni ne change sa date d'annulation", async () => {
    const { synchronize, getSales } = await setUpFestival();
    fakeHelloAsso({ orders: [paidOrder] });
    await synchronize();
    fakeHelloAsso({ orders: [refundedVersionOf(paidOrder)] });
    await synchronize();
    const cancelledSales = await getSales(paidOrder.id);

    fakeHelloAsso({ orders: [refundedVersionOf(paidOrder)] });
    await synchronize();
    fakeHelloAsso({ orders: [paidOrder] });
    await synchronize();

    expect(await getSales(paidOrder.id)).toEqual(cancelledSales);
  });

  it("ignore un remboursement sur une édition clôturée et le signale dans les logs", async () => {
    const { synchronize, getSales, getRealCosts, closeEdition } =
      await setUpFestival();
    fakeHelloAsso({ orders: [paidOrder, secondPaidOrder] });
    await synchronize();
    await closeEdition();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    fakeHelloAsso({
      orders: [refundedVersionOf(paidOrder), secondPaidOrder],
    });
    await synchronize();

    const sales = await getSales(paidOrder.id);
    expect([...sales.values()]).toEqual([
      expect.objectContaining(active),
      expect.objectContaining(active),
    ]);
    expect(await getRealCosts()).toEqual({
      "Pass samedi": 25,
      "Pass week-end": 80,
    });
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining("édition clôturée"),
    );
    expect(warn.mock.calls.flat().join(" ")).toContain(String(paidOrder.id));
  });

  it("n'importe aucune nouvelle commande dans une édition clôturée et le signale dans les logs", async () => {
    const { synchronize, getSales, getRealCosts, closeEdition } =
      await setUpFestival();
    fakeHelloAsso({ orders: [paidOrder] });
    await synchronize();
    await closeEdition();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    fakeHelloAsso({ orders: [paidOrder, secondPaidOrder] });

    expect(await synchronize()).toEqual([]);
    expect((await getSales(secondPaidOrder.id)).size).toBe(0);
    expect(await getRealCosts()).toEqual({
      "Pass samedi": 25,
      "Pass week-end": 40,
    });
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining("édition clôturée"),
    );
    expect(warn.mock.calls.flat().join(" ")).toContain(
      String(secondPaidOrder.id),
    );
  });

  it("ne crée aucune vente en relançant la synchronisation d'une commande remboursée", async () => {
    const { synchronize, getSales } = await setUpFestival();
    fakeHelloAsso({ orders: [paidOrder] });
    await synchronize();
    fakeHelloAsso({ orders: [refundedVersionOf(paidOrder)] });

    expect(await synchronize()).toEqual([]);
    expect(await synchronize()).toEqual([]);
    expect((await getSales(paidOrder.id)).size).toBe(2);
  });
});
