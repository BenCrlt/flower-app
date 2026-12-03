import { describe, expect, it } from "vitest";
import { sendGraphQL } from "../utils/app.js";
import { signIn } from "../utils/auth.js";
import {
  createBudgetLine,
  createEdition,
  createOrigin,
  createUser,
} from "../utils/factories.js";

const VALIDATE_ORDER = /* GraphQL */ `
  mutation ValidateOrder(
    $editionId: Float!
    $originId: Float!
    $paymentMethod: ValidateOrderPaymentMethodInput!
    $sales: [ValidateOrderSalesInput!]!
  ) {
    validateOrder(
      editionId: $editionId
      originId: $originId
      paymentMethod: $paymentMethod
      sales: $sales
    ) {
      id
    }
  }
`;

const UPDATE_ESTIMATED_UNIT_PRICE = /* GraphQL */ `
  mutation UpdateBudgetLine($id: Float!, $estimatedUnitPrice: Float) {
    updateBudgetLine(id: $id, estimatedUnitPrice: $estimatedUnitPrice) {
      id
    }
  }
`;

const REAL_AMOUNTS = /* GraphQL */ `
  query RealAmounts($editionId: Float!) {
    orders(editionId: $editionId) {
      totalAmount
      sales {
        unitPrice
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

type RealAmountsData = {
  orders: { totalAmount: number; sales: { unitPrice: string }[] }[];
  budgetLines: { id: number; realCost: number | null }[];
  edition: { totalIncome: number };
};

describe("Prix de vente figé au moment de la vente", () => {
  it("modifier le prix estimé de la ligne ne change pas le réel des ventes déjà faites", async () => {
    const edition = await createEdition();
    const biere = await createBudgetLine({
      editionId: edition.id,
      name: "Bière",
      estimatedUnitPrice: "3.00",
    });
    const bar = await createOrigin({ budgetLineIds: [biere.id] });
    const cookie = await signIn(await createUser());

    const validation = await sendGraphQL({
      query: VALIDATE_ORDER,
      cookie,
      variables: {
        editionId: edition.id,
        originId: bar.id,
        paymentMethod: "cash",
        sales: [{ budgetLineId: biere.id, quantity: 2 }],
      },
    });
    expect(validation.errors).toBeUndefined();

    const update = await sendGraphQL({
      query: UPDATE_ESTIMATED_UNIT_PRICE,
      cookie,
      variables: { id: biere.id, estimatedUnitPrice: 3.5 },
    });
    expect(update.errors).toBeUndefined();

    const { data, errors } = await sendGraphQL<RealAmountsData>({
      query: REAL_AMOUNTS,
      cookie,
      variables: { editionId: edition.id },
    });
    expect(errors).toBeUndefined();
    expect(data?.orders).toEqual([
      { totalAmount: 6, sales: [{ unitPrice: "3.00" }] },
    ]);
    expect(data?.budgetLines).toEqual([{ id: biere.id, realCost: 6 }]);
    expect(data?.edition.totalIncome).toBe(6);
  });

  it("une vente à prix libre enregistre le montant saisi comme prix de vente", async () => {
    const edition = await createEdition();
    const don = await createBudgetLine({
      editionId: edition.id,
      name: "Don",
      estimatedUnitPrice: "0.00",
      isFreePrice: true,
    });
    const bar = await createOrigin({ budgetLineIds: [don.id] });
    const cookie = await signIn(await createUser());

    const validation = await sendGraphQL({
      query: VALIDATE_ORDER,
      cookie,
      variables: {
        editionId: edition.id,
        originId: bar.id,
        paymentMethod: "card",
        sales: [{ budgetLineId: don.id, quantity: 1, unitPrice: 12.5 }],
      },
    });
    expect(validation.errors).toBeUndefined();

    const { data } = await sendGraphQL<RealAmountsData>({
      query: REAL_AMOUNTS,
      cookie,
      variables: { editionId: edition.id },
    });
    expect(data?.orders).toEqual([
      { totalAmount: 12.5, sales: [{ unitPrice: "12.50" }] },
    ]);
    expect(data?.budgetLines).toEqual([{ id: don.id, realCost: 12.5 }]);
    expect(data?.edition.totalIncome).toBe(12.5);
  });
});
