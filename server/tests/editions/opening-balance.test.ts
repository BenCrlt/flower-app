import { describe, expect, it } from "vitest";
import { sendGraphQL } from "../utils/app.js";
import { signIn } from "../utils/auth.js";
import {
  closeEdition,
  getEditions,
  NEXT_EDITION,
  validateOrder,
} from "../utils/documents.js";
import {
  createBudgetLine,
  createEdition,
  createOrigin,
  createUser,
} from "../utils/factories.js";

const ADD_VENDOR = /* GraphQL */ `
  mutation AddVendor($name: String!) {
    addOrUpdateVendor(name: $name) {
      id
    }
  }
`;

const ADD_INVOICE = /* GraphQL */ `
  mutation AddInvoice(
    $editionId: Float!
    $vendorId: Float!
    $authorId: String!
    $totalAmount: Float!
    $payments: [AddInvoicePaymentsInput!]!
  ) {
    addInvoice(
      editionId: $editionId
      vendorId: $vendorId
      authorId: $authorId
      name: "Facture"
      status: PAID
      totalAmount: $totalAmount
      payments: $payments
    ) {
      id
    }
  }
`;

const ADD_EDITION = /* GraphQL */ `
  mutation AddEdition($openingBalance: Float) {
    addEdition(
      name: "Nouvelle édition"
      startDate: "2027-06-26T14:00:00.000Z"
      endDate: "2027-06-27T10:00:00.000Z"
      openingBalance: $openingBalance
    ) {
      id
      openingBalance
    }
  }
`;

const UPDATE_EDITION = /* GraphQL */ `
  mutation UpdateEdition($id: Float!, $openingBalance: Float) {
    updateEdition(id: $id, openingBalance: $openingBalance) {
      id
      openingBalance
    }
  }
`;

describe("Solde d'ouverture", () => {
  it("la nouvelle édition hérite au centime près du solde de clôture", async () => {
    const edition = await createEdition({ openingBalance: 1000 });
    const biere = await createBudgetLine({
      editionId: edition.id,
      name: "Bière",
      estimatedUnitPrice: "12.25",
    });
    const sono = await createBudgetLine({
      editionId: edition.id,
      name: "Sono",
      lineType: "expense",
    });
    const bar = await createOrigin({ budgetLineIds: [biere.id] });
    const tresorier = await createUser();
    const cookie = await signIn(tresorier);

    // Réel des recettes : 2 × 12,25 = 24,50 €
    const order = await validateOrder(cookie, {
      editionId: edition.id,
      originId: bar.id,
      paymentMethod: "cash",
      sales: [{ budgetLineId: biere.id, quantity: 2 }],
    });
    expect(order.errors).toBeUndefined();

    // Réel des dépenses : une facture payée de 40,01 €
    const vendor = await sendGraphQL<{ addOrUpdateVendor: { id: number } }>({
      query: ADD_VENDOR,
      cookie,
      variables: { name: "Loueur de sono" },
    });
    const invoice = await sendGraphQL({
      query: ADD_INVOICE,
      cookie,
      variables: {
        editionId: edition.id,
        vendorId: vendor.data!.addOrUpdateVendor.id,
        authorId: tresorier.id,
        totalAmount: 40.01,
        payments: [{ budgetLineId: sono.id, quantity: 1, unitPrice: 40.01 }],
      },
    });
    expect(invoice.errors).toBeUndefined();

    // 1 000,00 + 24,50 + 250,00 − 40,01 = 1 234,49 €
    const closing = await closeEdition(cookie, edition.id, 250);
    expect(closing.errors).toBeUndefined();

    const nextEdition = (await getEditions(cookie)).find(
      (candidate) => candidate.id === closing.data!.closeEdition!.id,
    );
    expect(nextEdition).toMatchObject({
      name: NEXT_EDITION.nextEditionName,
      active: true,
      openingBalance: 1234.49,
    });
  });

  it("une édition peut être créée avec un solde d'ouverture en centimes", async () => {
    const cookie = await signIn(await createUser());

    const { data, errors } = await sendGraphQL<{
      addEdition: { id: number; openingBalance: number };
    }>({
      query: ADD_EDITION,
      cookie,
      variables: { openingBalance: 1234.56 },
    });

    expect(errors).toBeUndefined();
    expect(data?.addEdition.openingBalance).toBe(1234.56);
  });

  it("le solde d'ouverture d'une édition peut être modifié avec des centimes", async () => {
    const edition = await createEdition();
    const cookie = await signIn(await createUser());

    await sendGraphQL({
      query: UPDATE_EDITION,
      cookie,
      variables: { id: edition.id, openingBalance: 99.99 },
    });

    expect(await getEditions(cookie)).toEqual([
      expect.objectContaining({ id: edition.id, openingBalance: 99.99 }),
    ]);
  });
});
