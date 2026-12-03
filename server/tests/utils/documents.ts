import { expect } from "vitest";
import { sendGraphQL } from "./app.js";

// Documents GraphQL partagés entre fichiers de test, avec leurs types de
// réponse et des raccourcis d'envoi. Un document propre à un seul fichier
// reste dans ce fichier.

export const VALIDATE_ORDER = /* GraphQL */ `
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

export type ValidateOrderVariables = {
  editionId: number;
  originId: number;
  paymentMethod: "cash" | "card";
  sales: { budgetLineId: number; quantity: number; unitPrice?: number }[];
};

export async function validateOrder(
  cookie: string,
  variables: ValidateOrderVariables,
) {
  return sendGraphQL<{ validateOrder: { id: number } | null }>({
    query: VALIDATE_ORDER,
    cookie,
    variables,
  });
}

export const CLOSE_EDITION = /* GraphQL */ `
  mutation CloseEdition(
    $editionId: Float!
    $incomeAdjustment: Float
    $nextEditionName: String!
    $nextEditionStartDate: String!
    $nextEditionEndDate: String!
  ) {
    closeEdition(
      editionId: $editionId
      incomeAdjustment: $incomeAdjustment
      nextEditionName: $nextEditionName
      nextEditionStartDate: $nextEditionStartDate
      nextEditionEndDate: $nextEditionEndDate
    ) {
      id
      name
      active
      openingBalance
    }
  }
`;

export type ClosedEditionResult = {
  id: number;
  name: string;
  active: boolean;
  openingBalance: number;
};

/** Édition ouverte par défaut à la clôture. */
export const NEXT_EDITION = {
  nextEditionName: "Flower 2027",
  nextEditionStartDate: "2027-06-26T14:00:00.000Z",
  nextEditionEndDate: "2027-06-27T10:00:00.000Z",
};

export async function closeEdition(
  cookie: string,
  editionId: number,
  incomeAdjustment?: number,
) {
  return sendGraphQL<{ closeEdition: ClosedEditionResult | null }>({
    query: CLOSE_EDITION,
    cookie,
    variables: {
      editionId,
      ...(incomeAdjustment !== undefined ? { incomeAdjustment } : {}),
      ...NEXT_EDITION,
    },
  });
}

export const EDITIONS = /* GraphQL */ `
  query Editions {
    editions {
      id
      name
      active
      openingBalance
    }
  }
`;

export type EditionResult = {
  id: number;
  name: string;
  active: boolean;
  openingBalance: number;
};

export async function getEditions(cookie: string): Promise<EditionResult[]> {
  const { data, errors } = await sendGraphQL<{ editions: EditionResult[] }>({
    query: EDITIONS,
    cookie,
  });
  expect(errors).toBeUndefined();
  return data!.editions;
}

export const ORDERS = /* GraphQL */ `
  query Orders($editionId: Float!) {
    orders(editionId: $editionId) {
      id
      helloAssoOrderId
      paymentMethod
      totalAmount
      origin {
        id
        name
      }
      author {
        id
      }
      sales {
        id
        helloAssoSaleItemId
        budgetLineId
        quantity
        unitPrice
        cancelledAt
        cancelledById
      }
    }
  }
`;

export type OrderSale = {
  id: number;
  helloAssoSaleItemId: number | null;
  budgetLineId: number;
  quantity: number;
  unitPrice: string;
  cancelledAt: string | null;
  cancelledById: string | null;
};

export type OrderResult = {
  id: number;
  helloAssoOrderId: number | null;
  paymentMethod: string;
  totalAmount: number;
  origin: { id: number; name: string } | null;
  author: { id: string } | null;
  sales: OrderSale[];
};

/** Commandes de l'édition, avec leurs ventes. */
export async function getOrders(
  cookie: string,
  editionId: number,
): Promise<OrderResult[]> {
  const { data, errors } = await sendGraphQL<{ orders: OrderResult[] }>({
    query: ORDERS,
    cookie,
    variables: { editionId },
  });
  expect(errors).toBeUndefined();
  return data!.orders;
}
