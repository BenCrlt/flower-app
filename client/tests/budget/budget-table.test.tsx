import { BudgetTable } from "@/features/budget/components/budget-table";
import {
  GetBudgetCategoriesDocument,
  GetBudgetLinesDocument,
  GetBudgetLinesQuery,
  GetEditionsDocument,
  LineType,
  LineTypeEnum,
} from "@/generated/graphql";
import { screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { aBudgetLine, anEdition } from "../utils/factories";
import { mockGraphQLQuery } from "../utils/msw";
import { renderScreen } from "../utils/render";

type BudgetLine = GetBudgetLinesQuery["budgetLines"][number];

function mockBudgetLines(lines: {
  income: BudgetLine[];
  expense: BudgetLine[];
}) {
  mockGraphQLQuery(GetBudgetLinesDocument, ({ budgetLineType }) => ({
    budgetLines:
      budgetLineType === LineTypeEnum.Income ? lines.income : lines.expense,
  }));
}

/** Intl uses (narrow) no-break spaces: normalise them for readability. */
const normalise = (text: string | null) => (text ?? "").replace(/\s/g, " ");

/**
 * Reads a budget line the way a user does: column header → displayed cell.
 * Also returns the cells so that their colour can be checked.
 */
function readLine(name: string) {
  const row = screen.getByRole("row", { name: new RegExp(name) });
  const table = row.closest("table");
  if (!table) throw new Error(`No table around the line ${name}`);
  const headers = within(table)
    .getAllByRole("columnheader")
    .map((header) => normalise(header.textContent).trim());
  const cells = within(row).getAllByRole("cell");

  const values: Record<string, string> = {};
  const elements: Record<string, HTMLElement> = {};
  headers.forEach((header, index) => {
    if (!header) return;
    values[header] = normalise(cells[index].textContent).trim();
    elements[header] = cells[index].firstElementChild as HTMLElement;
  });
  return { values, cells: elements };
}

const GREEN = "text-green-600";
const RED = "text-red-600";

describe("Tableau du budget", () => {
  beforeEach(() => {
    mockGraphQLQuery(GetEditionsDocument, { editions: [anEdition()] });
    mockGraphQLQuery(GetBudgetCategoriesDocument, { budgetCategories: [] });
    mockBudgetLines({
      income: [
        aBudgetLine({
          id: 1,
          name: "Billets vendredi",
          lineType: LineType.Income,
          estimatedQuantity: 10,
          estimatedUnitPrice: "20",
          realCost: 240,
          salesCount: 12,
        }),
        aBudgetLine({
          id: 2,
          name: "Bières",
          lineType: LineType.Income,
          estimatedQuantity: 100,
          estimatedUnitPrice: "3",
          realCost: 210,
          salesCount: 70,
        }),
        aBudgetLine({
          id: 3,
          name: "Tote bags",
          lineType: LineType.Income,
          estimatedQuantity: 5,
          estimatedUnitPrice: "10",
          realCost: null,
          salesCount: 0,
        }),
        aBudgetLine({
          id: 4,
          name: "Dons",
          lineType: LineType.Income,
          estimatedQuantity: 0,
          estimatedUnitPrice: "5",
          realCost: 30,
          salesCount: 3,
        }),
      ],
      expense: [
        aBudgetLine({
          id: 10,
          name: "Location scène",
          lineType: LineType.Expense,
          estimatedQuantity: 1,
          estimatedUnitPrice: "1500",
          realCost: 1350.5,
          salesCount: 0,
        }),
        aBudgetLine({
          id: 11,
          name: "Cachets artistes",
          lineType: LineType.Expense,
          estimatedQuantity: 2,
          estimatedUnitPrice: "400",
          realCost: 1000,
          salesCount: 0,
        }),
        aBudgetLine({
          id: 12,
          name: "Groupe électrogène",
          lineType: LineType.Expense,
          estimatedQuantity: 0,
          estimatedUnitPrice: "0",
          realCost: 420,
          salesCount: 0,
        }),
        aBudgetLine({
          id: 13,
          name: "Assurance",
          lineType: LineType.Expense,
          estimatedQuantity: 0,
          estimatedUnitPrice: "0",
          realCost: 0,
          salesCount: 0,
        }),
      ],
    });
  });

  it("affiche l'estimé, le réel et l'écart en pourcentage puis en euros de chaque ligne", async () => {
    const { user } = renderScreen(<BudgetTable />);
    await screen.findByText("Billets vendredi");

    expect(readLine("Billets vendredi").values).toMatchObject({
      Estimé: "200,00 €",
      Réel: "240,00 €",
      Écart: "+20.00%",
    });
    expect(readLine("Bières").values).toMatchObject({
      Estimé: "300,00 €",
      Réel: "210,00 €",
      Écart: "-30.00%",
    });

    await user.click(screen.getByRole("button", { name: "Écart en %" }));

    expect(readLine("Billets vendredi").values.Écart).toBe("+40,00 €");
    expect(readLine("Bières").values.Écart).toBe("-90,00 €");
  });

  it("donne un écart en pourcentage cohérent quand l'estimé vaut 0", async () => {
    const { user } = renderScreen(<BudgetTable />);
    await screen.findByText("Dons");

    // Aucun pourcentage n'a de sens par rapport à un estimé nul…
    expect(readLine("Dons").values.Écart).toBe("-");

    await user.click(screen.getByRole("tab", { name: "Dépenses" }));
    await screen.findByText("Assurance");

    // …sauf s'il n'y a pas d'écart du tout.
    expect(readLine("Assurance").values).toMatchObject({
      Estimé: "0,00 €",
      Réel: "0,00 €",
      Écart: "+0.00%",
    });
    expect(readLine("Groupe électrogène").values.Écart).toBe("-");

    await user.click(screen.getByRole("button", { name: "Écart en %" }));

    expect(readLine("Assurance").values.Écart).toBe("+0,00 €");
    expect(readLine("Groupe électrogène").values.Écart).toBe("+420,00 €");
  });

  it("donne dans la vue d'ensemble le même écart en pourcentage que dans le tableau", async () => {
    mockBudgetLines({
      income: [
        aBudgetLine({
          id: 4,
          name: "Dons",
          estimatedQuantity: 0,
          estimatedUnitPrice: "5",
          realCost: 30,
          salesCount: 3,
        }),
      ],
      expense: [],
    });
    renderScreen(<BudgetTable />);
    await screen.findByText("Dons");

    const overview = screen.getByRole("region", {
      name: "Vue d'ensemble des recettes",
    });
    const [estimated, real, gap] = within(overview).getAllByRole("definition");
    expect(normalise(estimated.textContent)).toBe("0,00 €");
    expect(normalise(real.textContent)).toBe("30,00 €");
    expect(gap).toHaveTextContent(/^-$/);
    expect(readLine("Dons").values.Écart).toBe("-");
  });

  it("affiche en vert un écart favorable et en rouge un écart défavorable", async () => {
    const { user } = renderScreen(<BudgetTable />);
    await screen.findByText("Billets vendredi");

    // Recettes : plus de recette est favorable.
    expect(readLine("Billets vendredi").cells.Écart).toHaveClass(GREEN);
    expect(readLine("Bières").cells.Écart).toHaveClass(RED);

    await user.click(screen.getByRole("tab", { name: "Dépenses" }));
    await screen.findByText("Location scène");

    // Dépenses : moins de dépense est favorable.
    expect(readLine("Location scène").values.Écart).toBe("-9.97%");
    expect(readLine("Location scène").cells.Écart).toHaveClass(GREEN);
    expect(readLine("Cachets artistes").values.Écart).toBe("+25.00%");
    expect(readLine("Cachets artistes").cells.Écart).toHaveClass(RED);

    // Pas d'écart : ni favorable ni défavorable.
    expect(readLine("Assurance").cells.Écart).not.toHaveClass(GREEN);
    expect(readLine("Assurance").cells.Écart).not.toHaveClass(RED);
  });

  it("affiche « - » comme réel d'une recette sans aucune vente", async () => {
    renderScreen(<BudgetTable />);
    await screen.findByText("Tote bags");

    expect(readLine("Tote bags").values).toMatchObject({
      Estimé: "50,00 €",
      Réel: "-",
      Écart: "-",
    });
  });

  it("regroupe les lignes imprévues dans leur propre section", async () => {
    const { user } = renderScreen(<BudgetTable />);
    await screen.findByText("Billets vendredi");

    const unplanned = screen.getByRole("region", { name: "Lignes imprévues" });
    expect(
      within(unplanned).getByRole("row", { name: /Dons/ }),
    ).toBeInTheDocument();
    expect(
      within(unplanned).queryByRole("row", { name: /Billets vendredi/ }),
    ).not.toBeInTheDocument();
    expect(screen.getAllByRole("row", { name: /Dons/ })).toHaveLength(1);

    await user.click(screen.getByRole("tab", { name: "Dépenses" }));
    await screen.findByText("Location scène");

    const unplannedExpenses = screen.getByRole("region", {
      name: "Lignes imprévues",
    });
    expect(readLine("Groupe électrogène").values).toMatchObject({
      Estimé: "0,00 €",
      Réel: "420,00 €",
      Écart: "-",
    });
    expect(
      within(unplannedExpenses).getByRole("row", {
        name: /Groupe électrogène/,
      }),
    ).toBeInTheDocument();
    expect(
      within(unplannedExpenses).queryByRole("row", { name: /Location scène/ }),
    ).not.toBeInTheDocument();
  });

  it("n'affiche pas de section imprévue quand il n'y en a aucune", async () => {
    mockBudgetLines({
      income: [
        aBudgetLine({
          id: 1,
          name: "Billets vendredi",
          estimatedQuantity: 10,
          estimatedUnitPrice: "20",
          realCost: 240,
          salesCount: 12,
        }),
      ],
      expense: [],
    });
    renderScreen(<BudgetTable />);
    await screen.findByText("Billets vendredi");

    expect(
      screen.queryByRole("region", { name: "Lignes imprévues" }),
    ).not.toBeInTheDocument();
  });
});
