import { describe, expect, it } from "vitest";
import { fakeHelloAsso } from "./fake-helloasso.js";
import { setUpFestival } from "./festival.js";
import {
  discountedOrder,
  orderWithUnmappedItem,
  paidOrder,
  unmappedOnlyOrder,
} from "./fixtures/orders.js";

describe("Synchronisation HelloAsso : montants et commandes", () => {
  it("enregistre chaque vente au montant payé sur HelloAsso, en euros", async () => {
    const { synchronize, getOrders } = await setUpFestival();
    fakeHelloAsso({ orders: [paidOrder] });

    await synchronize();

    const [order] = await getOrders();
    expect(order!.sales).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          helloAssoSaleItemId: paidOrder.items[0]!.id,
          unitPrice: "25.00",
        }),
        expect.objectContaining({
          helloAssoSaleItemId: paidOrder.items[1]!.id,
          unitPrice: "40.00",
        }),
      ]),
    );
  });

  it("enregistre un article payé avec un code promo au montant réduit", async () => {
    const { synchronize, getOrders } = await setUpFestival();
    fakeHelloAsso({ orders: [discountedOrder] });

    await synchronize();

    const [order] = await getOrders();
    expect(order!.sales).toEqual([
      expect.objectContaining({
        helloAssoSaleItemId: discountedOrder.items[0]!.id,
        unitPrice: "19.99",
      }),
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
      expect.objectContaining({
        helloAssoOrderId: orderWithUnmappedItem.id,
        sales: [
          expect.objectContaining({
            helloAssoSaleItemId: orderWithUnmappedItem.items[0]!.id,
            unitPrice: "25.00",
          }),
        ],
      }),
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
