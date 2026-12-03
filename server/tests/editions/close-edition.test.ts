import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db } from "../../src/db/index.js";
import {
  editionsTable,
  ordersTable,
  salesTable,
} from "../../src/db/schema/index.js";
import { sendGraphQL } from "../utils/app.js";
import { signIn } from "../utils/auth.js";
import { waitForLockWait } from "../utils/database.js";
import {
  createBudgetLine,
  createEdition,
  createOrder,
  createOrigin,
  createUser,
} from "../utils/factories.js";

const CLOSE_EDITION = /* GraphQL */ `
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
    }
  }
`;

const EDITIONS = /* GraphQL */ `
  query Editions {
    editions {
      id
      name
      active
    }
  }
`;

const CLOSED_EDITION_INCOME = /* GraphQL */ `
  query ClosedEditionIncome($editionId: Float!) {
    edition(id: $editionId) {
      totalIncome
    }
    orders(editionId: $editionId) {
      totalAmount
      sales {
        quantity
        unitPrice
        budgetLine {
          name
          lineType
        }
      }
    }
  }
`;

const EDITION_OPENING_BALANCE = /* GraphQL */ `
  query EditionOpeningBalance($editionId: Float!) {
    edition(id: $editionId) {
      openingBalance
    }
  }
`;

type Edition = { id: number; name: string; active: boolean };

type ClosedEditionIncomeData = {
  edition: { totalIncome: number } | null;
  orders: {
    totalAmount: number;
    sales: {
      quantity: number;
      unitPrice: string;
      budgetLine: { name: string; lineType: string } | null;
    }[];
  }[];
};

const NEXT_EDITION = {
  nextEditionName: "Flower 2027",
  nextEditionStartDate: "2027-06-26T14:00:00.000Z",
  nextEditionEndDate: "2027-06-27T10:00:00.000Z",
};

async function closeEdition(
  cookie: string,
  editionId: number,
  incomeAdjustment?: number,
) {
  return sendGraphQL<{ closeEdition: Edition | null }>({
    query: CLOSE_EDITION,
    cookie,
    variables: {
      editionId,
      ...(incomeAdjustment !== undefined ? { incomeAdjustment } : {}),
      ...NEXT_EDITION,
    },
  });
}

async function getEditions(cookie: string) {
  const { data } = await sendGraphQL<{ editions: Edition[] }>({
    query: EDITIONS,
    cookie,
  });
  return data!.editions;
}

async function getClosedEditionIncome(cookie: string, editionId: number) {
  const { data, errors } = await sendGraphQL<ClosedEditionIncomeData>({
    query: CLOSED_EDITION_INCOME,
    cookie,
    variables: { editionId },
  });
  expect(errors).toBeUndefined();
  return data!;
}

describe("Clôture d'édition", () => {
  it("rend l'édition clôturée inactive et la nouvelle édition active", async () => {
    const edition = await createEdition({ name: "Flower 2026" });
    const ancienne = await createEdition({
      name: "Flower 2025",
      active: false,
    });
    const cookie = await signIn(await createUser());

    const { data, errors } = await closeEdition(cookie, edition.id);

    expect(errors).toBeUndefined();
    expect(data?.closeEdition).toMatchObject({
      name: "Flower 2027",
      active: true,
    });
    const nouvelle = data!.closeEdition!;
    const editions = await getEditions(cookie);
    expect(editions).toHaveLength(3);
    expect(editions).toEqual(
      expect.arrayContaining([
        { id: edition.id, name: "Flower 2026", active: false },
        { id: ancienne.id, name: "Flower 2025", active: false },
        { id: nouvelle.id, name: "Flower 2027", active: true },
      ]),
    );
    expect(editions.filter((e) => e.active)).toHaveLength(1);
  });

  it("enregistre un écart de clôture positif comme une recette de l'édition clôturée", async () => {
    const edition = await createEdition();
    const biere = await createBudgetLine({ editionId: edition.id });
    await createOrder({
      editionId: edition.id,
      sales: [{ budgetLineId: biere.id, quantity: 4, unitPrice: "10.00" }],
    });
    const cookie = await signIn(await createUser());

    const { errors } = await closeEdition(cookie, edition.id, 25.5);

    expect(errors).toBeUndefined();
    const { edition: closed, orders } = await getClosedEditionIncome(
      cookie,
      edition.id,
    );
    expect(closed?.totalIncome).toBe(65.5);
    expect(orders).toEqual(
      expect.arrayContaining([
        {
          totalAmount: 25.5,
          sales: [
            {
              quantity: 1,
              unitPrice: "25.50",
              budgetLine: { name: "Écart de clôture", lineType: "INCOME" },
            },
          ],
        },
      ]),
    );
    expect(orders).toHaveLength(2);
  });

  it("enregistre un écart de clôture négatif comme une recette de l'édition clôturée", async () => {
    const edition = await createEdition();
    const biere = await createBudgetLine({ editionId: edition.id });
    await createOrder({
      editionId: edition.id,
      sales: [{ budgetLineId: biere.id, quantity: 4, unitPrice: "10.00" }],
    });
    const cookie = await signIn(await createUser());

    const { errors } = await closeEdition(cookie, edition.id, -12.3);

    expect(errors).toBeUndefined();
    const { edition: closed, orders } = await getClosedEditionIncome(
      cookie,
      edition.id,
    );
    expect(closed?.totalIncome).toBe(27.7);
    expect(orders).toEqual(
      expect.arrayContaining([
        {
          totalAmount: -12.3,
          sales: [
            {
              quantity: 1,
              unitPrice: "-12.30",
              budgetLine: { name: "Écart de clôture", lineType: "INCOME" },
            },
          ],
        },
      ]),
    );
    expect(orders).toHaveLength(2);
  });

  it("ne crée aucune vente d'ajustement pour une clôture sans écart", async () => {
    const edition = await createEdition();
    const biere = await createBudgetLine({ editionId: edition.id });
    await createOrder({
      editionId: edition.id,
      sales: [{ budgetLineId: biere.id, quantity: 4, unitPrice: "10.00" }],
    });
    const cookie = await signIn(await createUser());

    const { errors } = await closeEdition(cookie, edition.id, 0);

    expect(errors).toBeUndefined();
    const { edition: closed, orders } = await getClosedEditionIncome(
      cookie,
      edition.id,
    );
    expect(closed?.totalIncome).toBe(40);
    expect(orders).toHaveLength(1);
    expect(orders[0]!.sales).toHaveLength(1);
    expect(orders[0]!.sales[0]!.budgetLine?.name).toBe(biere.name);
  });

  it("refuse de clôturer une édition déjà inactive", async () => {
    await createEdition({ name: "Flower 2026" });
    const ancienne = await createEdition({
      name: "Flower 2025",
      active: false,
    });
    const cookie = await signIn(await createUser());

    const { data, errors } = await closeEdition(cookie, ancienne.id, 10);

    expect(errors?.[0]?.message).toBe("Cette édition n'est pas active");
    expect(data?.closeEdition ?? null).toBeNull();
    const editions = await getEditions(cookie);
    expect(editions).toHaveLength(2);
    expect(editions.filter((e) => e.active).map((e) => e.name)).toEqual([
      "Flower 2026",
    ]);
    const { orders } = await getClosedEditionIncome(cookie, ancienne.id);
    expect(orders).toEqual([]);
  });

  it("ne clôture qu'une fois une édition clôturée par deux requêtes simultanées", async () => {
    const edition = await createEdition();
    const cookie = await signIn(await createUser());

    const results = await Promise.all([
      closeEdition(cookie, edition.id, 10),
      closeEdition(cookie, edition.id, 10),
    ]);

    const succeeded = results.filter(({ errors }) => !errors);
    const refused = results.filter(({ errors }) => errors);
    expect(succeeded).toHaveLength(1);
    expect(refused.map(({ errors }) => errors?.[0]?.message)).toEqual([
      "Cette édition n'est pas active",
    ]);
    const editions = await getEditions(cookie);
    expect(editions).toHaveLength(2);
    const { orders } = await getClosedEditionIncome(cookie, edition.id);
    expect(orders).toHaveLength(1);
  });

  it("compte dans le solde de clôture une vente encaissée pendant la clôture", async () => {
    const edition = await createEdition({ openingBalance: 100 });
    const biere = await createBudgetLine({ editionId: edition.id });
    const origin = await createOrigin({ budgetLineIds: [biere.id] });
    const cookie = await signIn(await createUser());

    // Encaissement en cours : comme validateOrder, il verrouille l'édition
    // (FOR SHARE) et n'est pas encore validé quand la clôture démarre.
    let commitOrder!: () => void;
    const orderCanCommit = new Promise<void>((resolve) => {
      commitOrder = resolve;
    });
    let orderWritten!: () => void;
    const orderIsWritten = new Promise<void>((resolve) => {
      orderWritten = resolve;
    });
    const pendingOrder = db.transaction(async (tx) => {
      await tx
        .select()
        .from(editionsTable)
        .where(eq(editionsTable.id, edition.id))
        .for("share");
      const [order] = await tx
        .insert(ordersTable)
        .values({
          editionId: edition.id,
          originId: origin.id,
          paymentMethod: "cash",
        })
        .returning();
      await tx.insert(salesTable).values({
        orderId: order!.id,
        budgetLineId: biere.id,
        quantity: 3,
        unitPrice: "10.00",
      });
      orderWritten();
      await orderCanCommit;
    });
    await orderIsWritten;

    const closing = closeEdition(cookie, edition.id);
    await waitForLockWait();
    commitOrder();
    await pendingOrder;
    const { data, errors } = await closing;

    expect(errors).toBeUndefined();
    const nextEditionId = data!.closeEdition!.id;
    const { data: next } = await sendGraphQL<{
      edition: { openingBalance: number } | null;
    }>({
      query: EDITION_OPENING_BALANCE,
      cookie,
      variables: { editionId: nextEditionId },
    });
    expect(next?.edition?.openingBalance).toBe(130);
  });
});
