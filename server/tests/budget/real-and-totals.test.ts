import { describe, expect, it } from "vitest";
import { sendGraphQL } from "../utils/app.js";
import { signIn } from "../utils/auth.js";
import {
  createBudgetLine,
  createEdition,
  createInvoice,
  createOrder,
  createUser,
} from "../utils/factories.js";

const BUDGET_LINES = /* GraphQL */ `
  query BudgetLines($editionId: Float!) {
    budgetLines(editionId: $editionId) {
      id
      realCost
    }
  }
`;

type BudgetLinesData = {
  budgetLines: { id: number; realCost: number | null }[];
};

const EDITION_TOTALS = /* GraphQL */ `
  query EditionTotals($id: Float!) {
    edition(id: $id) {
      totalPrevisionnalIncome
      totalIncome
      totalPrevisionnalExpense
      totalExpense
    }
  }
`;

type EditionTotalsData = {
  edition: {
    totalPrevisionnalIncome: number;
    totalIncome: number;
    totalPrevisionnalExpense: number;
    totalExpense: number;
  } | null;
};

async function getRealByLineId(editionId: number, cookie: string) {
  const { data, errors } = await sendGraphQL<BudgetLinesData>({
    query: BUDGET_LINES,
    cookie,
    variables: { editionId },
  });
  expect(errors).toBeUndefined();
  return new Map(data!.budgetLines.map((line) => [line.id, line.realCost]));
}

describe("Réel des lignes budgétaires", () => {
  it("le réel d'une ligne de recette est la somme de ses ventes", async () => {
    const edition = await createEdition();
    const biere = await createBudgetLine({
      editionId: edition.id,
      estimatedUnitPrice: "3.50",
    });
    const tshirt = await createBudgetLine({
      editionId: edition.id,
      estimatedUnitPrice: "15.00",
    });
    await createOrder({
      editionId: edition.id,
      sales: [
        { budgetLineId: biere.id, quantity: 2, unitPrice: "3.00" },
        { budgetLineId: tshirt.id, quantity: 1, unitPrice: "15.00" },
      ],
    });
    await createOrder({
      editionId: edition.id,
      sales: [{ budgetLineId: biere.id, quantity: 3, unitPrice: "3.50" }],
    });
    const cookie = await signIn(await createUser());

    const realByLineId = await getRealByLineId(edition.id, cookie);

    // 2 × 3,00 + 3 × 3,50
    expect(realByLineId.get(biere.id)).toBe(16.5);
    expect(realByLineId.get(tshirt.id)).toBe(15);
  });

  it("le réel d'une ligne de dépense ne compte que les paiements des factures payées", async () => {
    const edition = await createEdition();
    const sono = await createBudgetLine({
      editionId: edition.id,
      lineType: "expense",
    });
    const tresorier = await createUser();
    await createInvoice({
      editionId: edition.id,
      authorId: tresorier.id,
      status: "PAID",
      payments: [
        { budgetLineId: sono.id, quantity: 2, unitPrice: "100.25" },
        { budgetLineId: sono.id, quantity: 1, unitPrice: "50.00" },
      ],
    });
    await createInvoice({
      editionId: edition.id,
      authorId: tresorier.id,
      status: "PENDING",
      payments: [{ budgetLineId: sono.id, quantity: 1, unitPrice: "1000.00" }],
    });
    await createInvoice({
      editionId: edition.id,
      authorId: tresorier.id,
      status: "CANCELLED",
      payments: [{ budgetLineId: sono.id, quantity: 1, unitPrice: "2000.00" }],
    });
    const cookie = await signIn(tresorier);

    const realByLineId = await getRealByLineId(edition.id, cookie);

    expect(realByLineId.get(sono.id)).toBe(250.5);
  });
});

describe("Totaux du budget d'une édition", () => {
  it("calcule l'estimé et le réel des recettes et des dépenses", async () => {
    const edition = await createEdition();
    const autreEdition = await createEdition({ active: false });
    const tresorier = await createUser();

    const biere = await createBudgetLine({
      editionId: edition.id,
      estimatedQuantity: 100,
      estimatedUnitPrice: "3.50",
    });
    const tshirt = await createBudgetLine({
      editionId: edition.id,
      estimatedQuantity: 20,
      estimatedUnitPrice: "15.00",
    });
    const sono = await createBudgetLine({
      editionId: edition.id,
      lineType: "expense",
      estimatedQuantity: 1,
      estimatedUnitPrice: "800.00",
    });
    const affiches = await createBudgetLine({
      editionId: edition.id,
      lineType: "expense",
      estimatedQuantity: 50,
      estimatedUnitPrice: "1.20",
    });

    await createOrder({
      editionId: edition.id,
      sales: [
        { budgetLineId: biere.id, quantity: 10, unitPrice: "3.50" },
        { budgetLineId: tshirt.id, quantity: 2, unitPrice: "15.00" },
      ],
    });
    await createInvoice({
      editionId: edition.id,
      authorId: tresorier.id,
      status: "PAID",
      payments: [
        { budgetLineId: sono.id, quantity: 1, unitPrice: "750.00" },
        { budgetLineId: affiches.id, quantity: 40, unitPrice: "1.25" },
      ],
    });
    await createInvoice({
      editionId: edition.id,
      authorId: tresorier.id,
      status: "PENDING",
      payments: [{ budgetLineId: sono.id, quantity: 1, unitPrice: "300.00" }],
    });

    // Budget d'une autre édition : ne compte pas dans les totaux.
    const biereAutreEdition = await createBudgetLine({
      editionId: autreEdition.id,
      estimatedQuantity: 1000,
      estimatedUnitPrice: "3.50",
    });
    const sonoAutreEdition = await createBudgetLine({
      editionId: autreEdition.id,
      lineType: "expense",
      estimatedQuantity: 1,
      estimatedUnitPrice: "5000.00",
    });
    await createOrder({
      editionId: autreEdition.id,
      sales: [
        { budgetLineId: biereAutreEdition.id, quantity: 7, unitPrice: "3.50" },
      ],
    });
    await createInvoice({
      editionId: autreEdition.id,
      authorId: tresorier.id,
      payments: [
        { budgetLineId: sonoAutreEdition.id, quantity: 1, unitPrice: "999" },
      ],
    });

    const cookie = await signIn(tresorier);
    const { data, errors } = await sendGraphQL<EditionTotalsData>({
      query: EDITION_TOTALS,
      cookie,
      variables: { id: edition.id },
    });

    expect(errors).toBeUndefined();
    expect(data?.edition).toEqual({
      // 100 × 3,50 + 20 × 15,00
      totalPrevisionnalIncome: 650,
      // 10 × 3,50 + 2 × 15,00
      totalIncome: 65,
      // 1 × 800,00 + 50 × 1,20
      totalPrevisionnalExpense: 860,
      // 750,00 + 40 × 1,25 (la facture en attente ne compte pas)
      totalExpense: 800,
    });
  });
});
