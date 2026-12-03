import { afterEach, describe, expect, it, vi } from "vitest";
import { fakeHelloAsso } from "./fake-helloasso.js";
import { setUpFestival } from "./festival.js";
import {
  canceledOrder,
  canceledVersionOf,
  paidOrder,
  partiallyRefundedOrder,
  partiallyRefundedVersionOf,
  refundedOrder,
  refundedVersionOf,
  secondPaidOrder,
} from "./fixtures/orders.js";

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
