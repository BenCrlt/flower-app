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
import { anEdition, aBudgetLine } from "../utils/factories";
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

/** Reads the overview card the way a user does: label → displayed value. */
async function readOverview(name: string) {
  const overview = await screen.findByRole("region", { name });
  const terms = within(overview).getAllByRole("term");
  const definitions = within(overview).getAllByRole("definition");

  return Object.fromEntries(
    terms.map((term, index) => [
      term.textContent,
      // Intl uses (narrow) no-break spaces: normalise them for readability.
      definitions[index].textContent?.replace(/\s/g, " "),
    ]),
  );
}

describe("Vue d'ensemble du budget", () => {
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
          realCost: 0,
          salesCount: 0,
        }),
      ],
      expense: [
        aBudgetLine({
          id: 4,
          name: "Location scène",
          lineType: LineType.Expense,
          estimatedQuantity: 1,
          estimatedUnitPrice: "1500",
          realCost: 1350.5,
          salesCount: 0,
        }),
        aBudgetLine({
          id: 5,
          name: "Cachets artistes",
          lineType: LineType.Expense,
          estimatedQuantity: 2,
          estimatedUnitPrice: "400",
          realCost: 1000,
          salesCount: 0,
        }),
      ],
    });
  });

  it("affiche l'estimé, le réel et l'écart des recettes", async () => {
    const { user } = renderScreen(<BudgetTable />);
    await screen.findByText("Billets vendredi");

    // Estimé 200 + 300 + 50 = 550 ; réel 240 + 210 + 0 = 450 ; écart -100
    expect(await readOverview("Vue d'ensemble des recettes")).toEqual({
      Estimé: "550,00 €",
      Réel: "450,00 €",
      Écart: "-18%",
    });

    await user.click(screen.getByRole("button", { name: "Écart en %" }));

    expect((await readOverview("Vue d'ensemble des recettes")).Écart).toBe(
      "-100,00 €",
    );
  });

  it("affiche l'estimé, le réel et l'écart des dépenses", async () => {
    const { user } = renderScreen(<BudgetTable />);

    await user.click(await screen.findByRole("tab", { name: "Dépenses" }));
    await screen.findByText("Location scène");

    // Estimé 1500 + 800 = 2300 ; réel 1350,50 + 1000 = 2350,50 ; écart +50,50
    expect(await readOverview("Vue d'ensemble des dépenses")).toEqual({
      Estimé: "2 300,00 €",
      Réel: "2 350,50 €",
      Écart: "+2%",
    });

    await user.click(screen.getByRole("button", { name: "Écart en %" }));

    expect((await readOverview("Vue d'ensemble des dépenses")).Écart).toBe(
      "+50,50 €",
    );
  });
});
