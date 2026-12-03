import { describe, expect, it } from "vitest";
import type {
  BudgetLine,
  Edition,
  OrderOrigin,
} from "../../src/db/schema/index.js";
import { signIn } from "../utils/auth.js";
import {
  getOrders as getEditionOrders,
  validateOrder as sendValidateOrder,
  type ValidateOrderVariables,
} from "../utils/documents.js";
import {
  createBudgetLine,
  createEdition,
  createOrigin,
  createUser,
} from "../utils/factories.js";

type Caisse = {
  edition: Edition;
  don: BudgetLine;
  biere: BudgetLine;
  bar: OrderOrigin;
  cookie: string;
};

async function createCaisse(): Promise<Caisse> {
  const edition = await createEdition();
  const don = await createBudgetLine({
    editionId: edition.id,
    name: "Don",
    isFreePrice: true,
    estimatedUnitPrice: "0.00",
  });
  const biere = await createBudgetLine({
    editionId: edition.id,
    name: "Bière",
    estimatedUnitPrice: "3.50",
  });
  const bar = await createOrigin({ budgetLineIds: [don.id, biere.id] });
  const cookie = await signIn(await createUser());
  return { edition, don, biere, bar, cookie };
}

async function validateOrder(
  caisse: Caisse,
  sales: ValidateOrderVariables["sales"],
) {
  return sendValidateOrder(caisse.cookie, {
    editionId: caisse.edition.id,
    originId: caisse.bar.id,
    paymentMethod: "cash",
    sales,
  });
}

/** Commandes de la caisse : total et ventes (ligne, quantité, prix). */
async function getOrders(caisse: Caisse) {
  const orders = await getEditionOrders(caisse.cookie, caisse.edition.id);
  return orders.map(({ totalAmount, sales }) => ({
    totalAmount,
    sales: sales.map(({ budgetLineId, quantity, unitPrice }) => ({
      budgetLineId,
      quantity,
      unitPrice,
    })),
  }));
}

describe("Vente à prix libre (caisse)", () => {
  it("enregistre la vente au montant saisi", async () => {
    const caisse = await createCaisse();

    const { errors } = await validateOrder(caisse, [
      { budgetLineId: caisse.don.id, quantity: 1, unitPrice: 12.5 },
    ]);

    expect(errors).toBeUndefined();
    expect(await getOrders(caisse)).toEqual([
      {
        totalAmount: 12.5,
        sales: [
          { budgetLineId: caisse.don.id, quantity: 1, unitPrice: "12.50" },
        ],
      },
    ]);
  });

  it("refuse une vente à prix libre sans montant", async () => {
    const caisse = await createCaisse();

    const { errors } = await validateOrder(caisse, [
      { budgetLineId: caisse.don.id, quantity: 1 },
    ]);

    expect(errors?.[0]?.message).toBe(
      "Montant requis pour le produit à prix libre : Don",
    );
    expect(await getOrders(caisse)).toEqual([]);
  });

  it("refuse une vente à prix libre avec une quantité différente de 1", async () => {
    const caisse = await createCaisse();

    const { errors } = await validateOrder(caisse, [
      { budgetLineId: caisse.don.id, quantity: 2, unitPrice: 5 },
    ]);

    expect(errors?.[0]?.message).toMatch(/^Quantité invalide.*: Don$/);
    expect(await getOrders(caisse)).toEqual([]);
  });

  it.each([
    { cas: "nul", montant: 0 },
    { cas: "sous le minimum", montant: 0.001 },
    { cas: "négatif", montant: -5 },
    { cas: "au-dessus du maximum", montant: 500.01 },
  ])("refuse un montant de prix libre $cas", async ({ montant }) => {
    const caisse = await createCaisse();

    const { errors } = await validateOrder(caisse, [
      { budgetLineId: caisse.don.id, quantity: 1, unitPrice: montant },
    ]);

    // Refus par la validation de l'entrée, sur le montant de la vente.
    expect(errors?.[0]?.extensions?.issues).toEqual([
      expect.objectContaining({ path: ["sales", 0, "unitPrice"] }),
    ]);
    expect(await getOrders(caisse)).toEqual([]);
  });

  it("accepte les montants de prix libre aux bornes", async () => {
    const caisse = await createCaisse();

    const minimum = await validateOrder(caisse, [
      { budgetLineId: caisse.don.id, quantity: 1, unitPrice: 0.01 },
    ]);
    const maximum = await validateOrder(caisse, [
      { budgetLineId: caisse.don.id, quantity: 1, unitPrice: 500 },
    ]);

    expect(minimum.errors).toBeUndefined();
    expect(maximum.errors).toBeUndefined();
    expect(await getOrders(caisse)).toHaveLength(2);
  });

  it("refuse un montant saisi sur un produit qui n'est pas à prix libre", async () => {
    const caisse = await createCaisse();

    const { errors } = await validateOrder(caisse, [
      { budgetLineId: caisse.biere.id, quantity: 1, unitPrice: 2 },
    ]);

    expect(errors?.[0]?.message).toBe(
      "Montant personnalisé interdit pour : Bière",
    );
    expect(await getOrders(caisse)).toEqual([]);
  });
});
