import { describe, expect, it } from "vitest";
import { sendGraphQL } from "../utils/app.js";
import { signIn } from "../utils/auth.js";
import {
  createBudgetCategory,
  createBudgetLine,
  createEdition,
  createOrder,
  createUser,
} from "../utils/factories.js";

const ADD_BUDGET_LINE = /* GraphQL */ `
  mutation AddBudgetLine(
    $name: String!
    $lineType: LineTypeEnum!
    $editionId: Float!
    $budgetCategoryId: Float!
    $estimatedQuantity: Int!
    $estimatedUnitPrice: Float!
    $isFreePrice: Boolean
  ) {
    addBudgetLine(
      name: $name
      lineType: $lineType
      editionId: $editionId
      budgetCategoryId: $budgetCategoryId
      estimatedQuantity: $estimatedQuantity
      estimatedUnitPrice: $estimatedUnitPrice
      isFreePrice: $isFreePrice
    ) {
      id
      isFreePrice
    }
  }
`;

const UPDATE_BUDGET_LINE = /* GraphQL */ `
  mutation UpdateBudgetLine($id: Float!, $isFreePrice: Boolean) {
    updateBudgetLine(id: $id, isFreePrice: $isFreePrice) {
      id
      isFreePrice
    }
  }
`;

const BUDGET_LINES = /* GraphQL */ `
  query BudgetLines($editionId: Float!) {
    budgetLines(editionId: $editionId) {
      id
      isFreePrice
    }
  }
`;

type BudgetLinesData = {
  budgetLines: { id: number; isFreePrice: boolean }[];
};

const FREE_PRICE_EXPENSE_ERROR =
  "Le prix libre est uniquement autorisé pour les lignes de type recette.";
const FREE_PRICE_WITH_SALES_ERROR =
  "Impossible de modifier le prix libre : cette ligne a déjà des ventes.";

async function getBudgetLines(editionId: number, cookie: string) {
  const { data } = await sendGraphQL<BudgetLinesData>({
    query: BUDGET_LINES,
    cookie,
    variables: { editionId },
  });
  return data!.budgetLines;
}

describe("Prix libre sur une ligne budgétaire", () => {
  it("refuse de créer une ligne de dépense à prix libre", async () => {
    const edition = await createEdition();
    const category = await createBudgetCategory();
    const cookie = await signIn(await createUser());

    const { errors } = await sendGraphQL({
      query: ADD_BUDGET_LINE,
      cookie,
      variables: {
        name: "Sono",
        lineType: "expense",
        editionId: edition.id,
        budgetCategoryId: category.id,
        estimatedQuantity: 1,
        estimatedUnitPrice: 800,
        isFreePrice: true,
      },
    });

    expect(errors?.[0]?.message).toBe(FREE_PRICE_EXPENSE_ERROR);
    expect(await getBudgetLines(edition.id, cookie)).toEqual([]);
  });

  it("accepte de créer une ligne de recette à prix libre", async () => {
    const edition = await createEdition();
    const category = await createBudgetCategory();
    const cookie = await signIn(await createUser());

    const { data, errors } = await sendGraphQL<{
      addBudgetLine: { id: number; isFreePrice: boolean };
    }>({
      query: ADD_BUDGET_LINE,
      cookie,
      variables: {
        name: "Don",
        lineType: "income",
        editionId: edition.id,
        budgetCategoryId: category.id,
        estimatedQuantity: 0,
        estimatedUnitPrice: 0,
        isFreePrice: true,
      },
    });

    expect(errors).toBeUndefined();
    expect(data?.addBudgetLine.isFreePrice).toBe(true);
  });

  it("refuse d'activer le prix libre sur une ligne de dépense", async () => {
    const edition = await createEdition();
    const sono = await createBudgetLine({
      editionId: edition.id,
      lineType: "expense",
    });
    const cookie = await signIn(await createUser());

    const { errors } = await sendGraphQL({
      query: UPDATE_BUDGET_LINE,
      cookie,
      variables: { id: sono.id, isFreePrice: true },
    });

    expect(errors?.[0]?.message).toBe(FREE_PRICE_EXPENSE_ERROR);
    expect(await getBudgetLines(edition.id, cookie)).toEqual([
      { id: sono.id, isFreePrice: false },
    ]);
  });

  it("refuse d'activer le prix libre sur une ligne qui a des ventes", async () => {
    const edition = await createEdition();
    const biere = await createBudgetLine({ editionId: edition.id });
    await createOrder({
      editionId: edition.id,
      sales: [{ budgetLineId: biere.id, quantity: 1, unitPrice: "10.00" }],
    });
    const cookie = await signIn(await createUser());

    const { errors } = await sendGraphQL({
      query: UPDATE_BUDGET_LINE,
      cookie,
      variables: { id: biere.id, isFreePrice: true },
    });

    expect(errors?.[0]?.message).toBe(FREE_PRICE_WITH_SALES_ERROR);
    expect(await getBudgetLines(edition.id, cookie)).toEqual([
      { id: biere.id, isFreePrice: false },
    ]);
  });

  it("refuse de désactiver le prix libre sur une ligne qui a des ventes", async () => {
    const edition = await createEdition();
    const don = await createBudgetLine({
      editionId: edition.id,
      isFreePrice: true,
    });
    await createOrder({
      editionId: edition.id,
      sales: [{ budgetLineId: don.id, quantity: 1, unitPrice: "7.00" }],
    });
    const cookie = await signIn(await createUser());

    const { errors } = await sendGraphQL({
      query: UPDATE_BUDGET_LINE,
      cookie,
      variables: { id: don.id, isFreePrice: false },
    });

    expect(errors?.[0]?.message).toBe(FREE_PRICE_WITH_SALES_ERROR);
    expect(await getBudgetLines(edition.id, cookie)).toEqual([
      { id: don.id, isFreePrice: true },
    ]);
  });

  it("permet d'activer le prix libre sur une ligne de recette sans vente", async () => {
    const edition = await createEdition();
    const don = await createBudgetLine({ editionId: edition.id });
    const cookie = await signIn(await createUser());

    const { data, errors } = await sendGraphQL<{
      updateBudgetLine: { id: number; isFreePrice: boolean };
    }>({
      query: UPDATE_BUDGET_LINE,
      cookie,
      variables: { id: don.id, isFreePrice: true },
    });

    expect(errors).toBeUndefined();
    expect(data?.updateBudgetLine).toEqual({ id: don.id, isFreePrice: true });
  });
});
