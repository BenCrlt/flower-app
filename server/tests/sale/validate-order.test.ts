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

const ORDERS = /* GraphQL */ `
  query Orders($editionId: Float!) {
    orders(editionId: $editionId) {
      id
      paymentMethod
      totalAmount
      origin {
        id
      }
      author {
        id
      }
      sales {
        budgetLineId
        quantity
      }
    }
  }
`;

type OrdersData = {
  orders: {
    id: number;
    paymentMethod: string;
    totalAmount: number;
    origin: { id: number } | null;
    author: { id: string } | null;
    sales: { budgetLineId: number; quantity: number }[];
  }[];
};

describe("Validation de commande (caisse)", () => {
  it("crée une commande et ses ventes pour une commande valide", async () => {
    const edition = await createEdition();
    const biere = await createBudgetLine({
      editionId: edition.id,
      name: "Bière",
      estimatedUnitPrice: "3.50",
    });
    const tshirt = await createBudgetLine({
      editionId: edition.id,
      name: "T-shirt",
      estimatedUnitPrice: "15.00",
    });
    const bar = await createOrigin({ budgetLineIds: [biere.id, tshirt.id] });
    const benevole = await createUser();
    const cookie = await signIn(benevole);

    const validation = await sendGraphQL<{ validateOrder: { id: number } }>({
      query: VALIDATE_ORDER,
      cookie,
      variables: {
        editionId: edition.id,
        originId: bar.id,
        paymentMethod: "card",
        sales: [
          { budgetLineId: biere.id, quantity: 2 },
          { budgetLineId: tshirt.id, quantity: 1 },
        ],
      },
    });
    expect(validation.errors).toBeUndefined();

    const { data } = await sendGraphQL<OrdersData>({
      query: ORDERS,
      cookie,
      variables: { editionId: edition.id },
    });

    expect(data?.orders).toHaveLength(1);
    const [order] = data!.orders;
    expect(order).toMatchObject({
      id: validation.data?.validateOrder.id,
      paymentMethod: "card",
      totalAmount: 22,
      origin: { id: bar.id },
      author: { id: benevole.id },
    });
    expect(order!.sales).toEqual(
      expect.arrayContaining([
        { budgetLineId: biere.id, quantity: 2 },
        { budgetLineId: tshirt.id, quantity: 1 },
      ]),
    );
    expect(order!.sales).toHaveLength(2);
  });
});
