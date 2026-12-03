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

type ValidateOrderVariables = {
  editionId: number;
  originId: number;
  paymentMethod: "cash" | "card";
  sales: { budgetLineId: number; quantity: number; unitPrice?: number }[];
};

async function validateOrder(
  cookie: string,
  variables: ValidateOrderVariables,
) {
  return sendGraphQL<{ validateOrder: { id: number } | null }>({
    query: VALIDATE_ORDER,
    cookie,
    variables,
  });
}

async function getOrders(cookie: string, editionId: number) {
  const { data, errors } = await sendGraphQL<OrdersData>({
    query: ORDERS,
    cookie,
    variables: { editionId },
  });
  expect(errors).toBeUndefined();
  return data!.orders;
}

describe("Contrôles à l'encaissement", () => {
  it("refuse une vente sur une ligne budgétaire d'une autre édition, sans rien enregistrer", async () => {
    const edition = await createEdition();
    const ancienneEdition = await createEdition({ active: false });
    const biere = await createBudgetLine({
      editionId: edition.id,
      name: "Bière",
    });
    const ancienneBiere = await createBudgetLine({
      editionId: ancienneEdition.id,
      name: "Bière 2025",
    });
    const bar = await createOrigin({
      budgetLineIds: [biere.id, ancienneBiere.id],
    });
    const cookie = await signIn(await createUser());

    const { errors } = await validateOrder(cookie, {
      editionId: edition.id,
      originId: bar.id,
      paymentMethod: "cash",
      sales: [
        { budgetLineId: biere.id, quantity: 1 },
        { budgetLineId: ancienneBiere.id, quantity: 1 },
      ],
    });

    expect(errors?.[0]?.message).toBe(
      "Ligne budgétaire d'une autre édition : Bière 2025",
    );
    expect(await getOrders(cookie, edition.id)).toEqual([]);
    expect(await getOrders(cookie, ancienneEdition.id)).toEqual([]);
  });

  it("refuse une vente sur une ligne budgétaire introuvable, sans rien enregistrer", async () => {
    const edition = await createEdition();
    const biere = await createBudgetLine({ editionId: edition.id });
    const bar = await createOrigin({ budgetLineIds: [biere.id] });
    const cookie = await signIn(await createUser());

    const { errors } = await validateOrder(cookie, {
      editionId: edition.id,
      originId: bar.id,
      paymentMethod: "cash",
      sales: [
        { budgetLineId: biere.id, quantity: 1 },
        { budgetLineId: 999_999, quantity: 1 },
      ],
    });

    expect(errors?.[0]?.message).toBe("Ligne budgétaire introuvable : 999999");
    expect(await getOrders(cookie, edition.id)).toEqual([]);
  });

  it("refuse une vente sur une ligne budgétaire de dépense, sans rien enregistrer", async () => {
    const edition = await createEdition();
    const biere = await createBudgetLine({ editionId: edition.id });
    const location = await createBudgetLine({
      editionId: edition.id,
      name: "Location sono",
      lineType: "expense",
    });
    const bar = await createOrigin({ budgetLineIds: [biere.id, location.id] });
    const cookie = await signIn(await createUser());

    const { errors } = await validateOrder(cookie, {
      editionId: edition.id,
      originId: bar.id,
      paymentMethod: "cash",
      sales: [
        { budgetLineId: biere.id, quantity: 1 },
        { budgetLineId: location.id, quantity: 1 },
      ],
    });

    expect(errors?.[0]?.message).toBe(
      "Vente interdite sur une ligne de dépense : Location sono",
    );
    expect(await getOrders(cookie, edition.id)).toEqual([]);
  });

  it("refuse une commande sur une édition clôturée, sans rien enregistrer", async () => {
    const editionCloturee = await createEdition({
      name: "Flower 2025",
      active: false,
    });
    await createEdition({ name: "Flower 2026" });
    const biere = await createBudgetLine({ editionId: editionCloturee.id });
    const bar = await createOrigin({ budgetLineIds: [biere.id] });
    const cookie = await signIn(await createUser());

    const { errors } = await validateOrder(cookie, {
      editionId: editionCloturee.id,
      originId: bar.id,
      paymentMethod: "cash",
      sales: [{ budgetLineId: biere.id, quantity: 1 }],
    });

    expect(errors?.[0]?.message).toBe("Édition clôturée : Flower 2025");
    expect(await getOrders(cookie, editionCloturee.id)).toEqual([]);
  });

  it("refuse une vente sur une ligne non rattachée à l'origine choisie, sans rien enregistrer", async () => {
    const edition = await createEdition();
    const biere = await createBudgetLine({ editionId: edition.id });
    const tshirt = await createBudgetLine({
      editionId: edition.id,
      name: "T-shirt",
    });
    const bar = await createOrigin({ name: "Bar", budgetLineIds: [biere.id] });
    await createOrigin({ name: "Merch", budgetLineIds: [tshirt.id] });
    const cookie = await signIn(await createUser());

    const { errors } = await validateOrder(cookie, {
      editionId: edition.id,
      originId: bar.id,
      paymentMethod: "cash",
      sales: [
        { budgetLineId: biere.id, quantity: 1 },
        { budgetLineId: tshirt.id, quantity: 1 },
      ],
    });

    expect(errors?.[0]?.message).toBe(
      "Ligne budgétaire non rattachée à l'origine Bar : T-shirt",
    );
    expect(await getOrders(cookie, edition.id)).toEqual([]);
  });

  it("refuse une commande sans aucune vente, sans rien enregistrer", async () => {
    const edition = await createEdition();
    const bar = await createOrigin();
    const cookie = await signIn(await createUser());

    const { errors } = await validateOrder(cookie, {
      editionId: edition.id,
      originId: bar.id,
      paymentMethod: "cash",
      sales: [],
    });

    expect(errors?.[0]?.message).toBe(
      "Commande vide : au moins une vente est requise",
    );
    expect(await getOrders(cookie, edition.id)).toEqual([]);
  });

  it("n'enregistre ni commande ni vente si l'écriture des ventes échoue", async () => {
    const edition = await createEdition();
    const biere = await createBudgetLine({ editionId: edition.id });
    const tshirt = await createBudgetLine({ editionId: edition.id });
    const bar = await createOrigin({ budgetLineIds: [biere.id, tshirt.id] });
    const cookie = await signIn(await createUser());

    // Une quantité hors des bornes de la colonne fait échouer l'écriture des
    // ventes en base, après l'écriture de la commande.
    const { errors } = await validateOrder(cookie, {
      editionId: edition.id,
      originId: bar.id,
      paymentMethod: "cash",
      sales: [
        { budgetLineId: biere.id, quantity: 1 },
        { budgetLineId: tshirt.id, quantity: 100_000 },
      ],
    });

    expect(errors).toHaveLength(1);
    expect(await getOrders(cookie, edition.id)).toEqual([]);
  });
});
