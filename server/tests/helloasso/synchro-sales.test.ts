import { describe, expect, it } from "vitest";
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
  FORM_SLUG,
  manyPaidOrders,
  orderWithUnmappedItem,
  paidOrder,
  secondPaidOrder,
  thirdPaidOrder,
  TIER_PARKING,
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
      paymentMethod
      origin {
        name
      }
      sales {
        helloAssoSaleItemId
        budgetLineId
        quantity
      }
    }
  }
`;

type OrdersData = {
  orders: {
    helloAssoOrderId: number | null;
    paymentMethod: string;
    origin: { name: string } | null;
    sales: {
      helloAssoSaleItemId: number | null;
      budgetLineId: number;
      quantity: number;
    }[];
  }[];
};

const byNumber = (a: number | null, b: number | null) => (a ?? 0) - (b ?? 0);

const MAY_2026 = { from: "2026-05-01", to: "2026-06-01" };

/** Édition reliée au formulaire HelloAsso, tarifs pass rattachés à des lignes. */
async function setUpFestival() {
  const edition = await createEdition();
  const passSamedi = await createBudgetLine({
    editionId: edition.id,
    name: "Pass samedi",
    helloAssoProductId: TIER_PASS_SAMEDI,
  });
  const passWeekend = await createBudgetLine({
    editionId: edition.id,
    name: "Pass week-end",
    helloAssoProductId: TIER_PASS_WEEKEND,
  });
  const config = await createHelloAssoConfig({
    editionId: edition.id,
    formSlug: FORM_SLUG,
  });
  const cookie = await signIn(await createUser());

  async function synchronize(period: { from: string; to: string }) {
    const response = await sendGraphQL<{ synchroSales: { id: number }[] }>({
      query: SYNCHRO_SALES,
      cookie,
      variables: { helloAssoConfigId: config.id, ...period },
    });
    expect(response.errors).toBeUndefined();
    return response;
  }

  async function getOrders() {
    const { data, errors } = await sendGraphQL<OrdersData>({
      query: ORDERS,
      cookie,
      variables: { editionId: edition.id },
    });
    expect(errors).toBeUndefined();
    return data!.orders;
  }

  return { edition, passSamedi, passWeekend, synchronize, getOrders };
}

describe("Synchronisation HelloAsso", () => {
  it("importe une commande payée avec ses ventes", async () => {
    const { passSamedi, passWeekend, synchronize, getOrders } =
      await setUpFestival();
    fakeHelloAsso({ orders: [paidOrder] });

    await synchronize(MAY_2026);

    const orders = await getOrders();
    expect(orders).toHaveLength(1);
    expect(orders[0]).toMatchObject({
      helloAssoOrderId: paidOrder.id,
      paymentMethod: "card",
      origin: { name: "HelloAsso" },
    });
    expect(orders[0]!.sales).toEqual(
      expect.arrayContaining([
        {
          helloAssoSaleItemId: paidOrder.items[0]!.id,
          budgetLineId: passSamedi.id,
          quantity: 1,
        },
        {
          helloAssoSaleItemId: paidOrder.items[1]!.id,
          budgetLineId: passWeekend.id,
          quantity: 1,
        },
      ]),
    );
    expect(orders[0]!.sales).toHaveLength(2);
  });

  it("ne crée aucune commande ni vente en relançant la même période", async () => {
    const { synchronize, getOrders } = await setUpFestival();
    fakeHelloAsso({ orders: [paidOrder, secondPaidOrder] });
    await synchronize(MAY_2026);

    const secondRun = await synchronize(MAY_2026);

    expect(secondRun.data?.synchroSales).toEqual([]);
    const orders = await getOrders();
    expect(
      orders.map((order) => order.helloAssoOrderId).sort(byNumber),
    ).toEqual([paidOrder.id, secondPaidOrder.id]);
    expect(orders.flatMap((order) => order.sales)).toHaveLength(3);
  });

  it("ne crée aucun doublon sur deux périodes qui se chevauchent", async () => {
    const { synchronize, getOrders } = await setUpFestival();
    fakeHelloAsso({ orders: [paidOrder, secondPaidOrder, thirdPaidOrder] });

    await synchronize({ from: "2026-05-01", to: "2026-05-20" });
    await synchronize({ from: "2026-05-10", to: "2026-06-01" });

    const orders = await getOrders();
    expect(
      orders.map((order) => order.helloAssoOrderId).sort(byNumber),
    ).toEqual([paidOrder.id, secondPaidOrder.id, thirdPaidOrder.id]);
    const saleItemIds = orders
      .flatMap((order) => order.sales)
      .map((sale) => sale.helloAssoSaleItemId);
    expect(saleItemIds.sort(byNumber)).toEqual([
      paidOrder.items[0]!.id,
      paidOrder.items[1]!.id,
      secondPaidOrder.items[0]!.id,
      thirdPaidOrder.items[0]!.id,
    ]);
  });

  it("ne crée aucun doublon quand deux synchronisations tournent en parallèle", async () => {
    const { synchronize, getOrders } = await setUpFestival();
    // La latence fait lire HelloAsso aux deux synchronisations avant que
    // l'une d'elles n'écrive : la manuelle et l'automatique se chevauchent.
    fakeHelloAsso({ orders: [paidOrder, secondPaidOrder], latencyMs: 50 });

    await Promise.all([synchronize(MAY_2026), synchronize(MAY_2026)]);

    const orders = await getOrders();
    expect(
      orders.map((order) => order.helloAssoOrderId).sort(byNumber),
    ).toEqual([paidOrder.id, secondPaidOrder.id]);
    expect(orders.flatMap((order) => order.sales)).toHaveLength(3);
  });

  it("ignore un article au tarif non rattaché, puis l'importe une fois le tarif rattaché", async () => {
    const { edition, synchronize, getOrders } = await setUpFestival();
    fakeHelloAsso({ orders: [orderWithUnmappedItem] });
    const [passItem, parkingItem] = orderWithUnmappedItem.items;

    await synchronize(MAY_2026);

    const ordersBefore = await getOrders();
    expect(ordersBefore).toHaveLength(1);
    expect(
      ordersBefore[0]!.sales.map((sale) => sale.helloAssoSaleItemId),
    ).toEqual([passItem!.id]);

    const parking = await createBudgetLine({
      editionId: edition.id,
      name: "Parking",
      helloAssoProductId: TIER_PARKING,
    });
    await synchronize(MAY_2026);

    const ordersAfter = await getOrders();
    expect(ordersAfter).toHaveLength(1);
    expect(ordersAfter[0]!.helloAssoOrderId).toBe(orderWithUnmappedItem.id);
    expect(ordersAfter[0]!.sales).toHaveLength(2);
    expect(ordersAfter[0]!.sales).toContainEqual({
      helloAssoSaleItemId: parkingItem!.id,
      budgetLineId: parking.id,
      quantity: 1,
    });
  });

  it("importe les commandes de toutes les pages de résultats", async () => {
    const { synchronize, getOrders } = await setUpFestival();
    // 45 commandes : trois pages de 20 (taille par défaut de HelloAsso).
    const orders = manyPaidOrders(45);
    const helloAsso = fakeHelloAsso({ orders });

    await synchronize({ from: "2026-04-01", to: "2026-05-01" });

    const importedOrders = await getOrders();
    expect(importedOrders).toHaveLength(45);
    expect(importedOrders.flatMap((order) => order.sales)).toHaveLength(45);
    expect(helloAsso.orderRequests).toHaveLength(3);
  });
});
