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
  discountedOrder,
  FORM_SLUG,
  orderWithUnmappedItem,
  paidOrder,
  TIER_PASS_SAMEDI,
  TIER_PASS_WEEKEND,
  unmappedOnlyOrder,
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
        unitPrice
      }
    }
  }
`;

type OrdersData = {
  orders: {
    helloAssoOrderId: number | null;
    sales: { helloAssoSaleItemId: number | null; unitPrice: string }[];
  }[];
};

const MAY_2026 = { from: "2026-05-01", to: "2026-06-01" };

async function setUpFestival({ mapTiers = true } = {}) {
  const edition = await createEdition();
  if (mapTiers) {
    // Prix estimés volontairement différents des montants payés.
    await createBudgetLine({
      editionId: edition.id,
      name: "Pass samedi",
      estimatedUnitPrice: "30.00",
      helloAssoProductId: TIER_PASS_SAMEDI,
    });
    await createBudgetLine({
      editionId: edition.id,
      name: "Pass week-end",
      estimatedUnitPrice: "45.00",
      helloAssoProductId: TIER_PASS_WEEKEND,
    });
  }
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

  async function getOrders() {
    const { data, errors } = await sendGraphQL<OrdersData>({
      query: ORDERS,
      cookie,
      variables: { editionId: edition.id },
    });
    expect(errors).toBeUndefined();
    return data!.orders;
  }

  return { synchronize, getOrders };
}

describe("Synchronisation HelloAsso : montants et commandes", () => {
  it("enregistre chaque vente au montant payé sur HelloAsso, en euros", async () => {
    const { synchronize, getOrders } = await setUpFestival();
    fakeHelloAsso({ orders: [paidOrder] });

    await synchronize();

    const [order] = await getOrders();
    expect(order!.sales).toEqual(
      expect.arrayContaining([
        { helloAssoSaleItemId: paidOrder.items[0]!.id, unitPrice: "25.00" },
        { helloAssoSaleItemId: paidOrder.items[1]!.id, unitPrice: "40.00" },
      ]),
    );
  });

  it("enregistre un article payé avec un code promo au montant réduit", async () => {
    const { synchronize, getOrders } = await setUpFestival();
    fakeHelloAsso({ orders: [discountedOrder] });

    await synchronize();

    const [order] = await getOrders();
    expect(order!.sales).toEqual([
      { helloAssoSaleItemId: discountedOrder.items[0]!.id, unitPrice: "19.99" },
    ]);
  });

  it("ne crée aucune commande quand aucun article n'est rattaché", async () => {
    const { synchronize, getOrders } = await setUpFestival();
    fakeHelloAsso({ orders: [unmappedOnlyOrder, paidOrder] });

    await synchronize();

    const orders = await getOrders();
    expect(orders.map((order) => order.helloAssoOrderId)).toEqual([
      paidOrder.id,
    ]);
  });

  it("crée une commande partiellement rattachée avec ses seules ventes rattachées", async () => {
    const { synchronize, getOrders } = await setUpFestival();
    fakeHelloAsso({ orders: [orderWithUnmappedItem] });

    await synchronize();

    const orders = await getOrders();
    expect(orders).toEqual([
      {
        helloAssoOrderId: orderWithUnmappedItem.id,
        sales: [
          {
            helloAssoSaleItemId: orderWithUnmappedItem.items[0]!.id,
            unitPrice: "25.00",
          },
        ],
      },
    ]);
  });

  it("n'importe rien, sans erreur, quand aucun tarif n'est rattaché", async () => {
    const { synchronize, getOrders } = await setUpFestival({
      mapTiers: false,
    });
    fakeHelloAsso({ orders: [paidOrder, unmappedOnlyOrder] });

    expect(await synchronize()).toEqual([]);
    expect(await getOrders()).toEqual([]);
  });

  it("n'importe rien, sans erreur, quand HelloAsso ne renvoie aucune commande", async () => {
    const { synchronize, getOrders } = await setUpFestival();
    fakeHelloAsso({ orders: [] });

    expect(await synchronize()).toEqual([]);
    expect(await getOrders()).toEqual([]);
  });
});
