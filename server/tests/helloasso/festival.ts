import { expect } from "vitest";
import { sendGraphQL } from "../utils/app.js";
import { signIn } from "../utils/auth.js";
import { closeEdition, getOrders } from "../utils/documents.js";
import {
  createBudgetLine,
  createEdition,
  createHelloAssoConfig,
  createUser,
} from "../utils/factories.js";
import {
  FORM_SLUG,
  TIER_PASS_SAMEDI,
  TIER_PASS_WEEKEND,
} from "./fixtures/orders.js";

export const SYNCHRO_SALES = /* GraphQL */ `
  mutation SynchroSales(
    $helloAssoConfigId: Float!
    $from: String!
    $to: String!
  ) {
    synchroSales(helloAssoConfigId: $helloAssoConfigId, from: $from, to: $to) {
      id
    }
  }
`;

const BUDGET_LINES = /* GraphQL */ `
  query BudgetLines($editionId: Float!) {
    budgetLines(editionId: $editionId) {
      name
      realCost
    }
  }
`;

/** Période qui couvre les commandes des fixtures. */
export const MAY_2026 = { from: "2026-05-01", to: "2026-06-01" };

/**
 * Édition reliée au formulaire HelloAsso, avec les lignes « Pass samedi » et
 * « Pass week-end ». Leurs prix estimés diffèrent volontairement des montants
 * payés. Sans `mapTiers`, les lignes ne sont rattachées à aucun tarif.
 */
export async function setUpFestival({ mapTiers = true } = {}) {
  const edition = await createEdition();
  const passSamedi = await createBudgetLine({
    editionId: edition.id,
    name: "Pass samedi",
    estimatedUnitPrice: "30.00",
    helloAssoProductId: mapTiers ? TIER_PASS_SAMEDI : null,
  });
  const passWeekend = await createBudgetLine({
    editionId: edition.id,
    name: "Pass week-end",
    estimatedUnitPrice: "45.00",
    helloAssoProductId: mapTiers ? TIER_PASS_WEEKEND : null,
  });
  const config = await createHelloAssoConfig({
    editionId: edition.id,
    formSlug: FORM_SLUG,
  });
  const cookie = await signIn(await createUser());

  /** Lance la synchronisation et renvoie les ventes créées. */
  async function synchronize(period = MAY_2026) {
    const response = await sendGraphQL<{ synchroSales: { id: number }[] }>({
      query: SYNCHRO_SALES,
      cookie,
      variables: { helloAssoConfigId: config.id, ...period },
    });
    expect(response.errors).toBeUndefined();
    return response.data!.synchroSales;
  }

  /** Ventes de la commande HelloAsso `helloAssoOrderId`, par article. */
  async function getSales(helloAssoOrderId: number) {
    const orders = await getOrders(cookie, edition.id);
    const order = orders.find(
      (candidate) => candidate.helloAssoOrderId === helloAssoOrderId,
    );
    return new Map(
      (order?.sales ?? []).map((sale) => [sale.helloAssoSaleItemId, sale]),
    );
  }

  /** Réel de chaque ligne, par nom (0 sans vente). */
  async function getRealCosts() {
    const { data, errors } = await sendGraphQL<{
      budgetLines: { name: string; realCost: number | null }[];
    }>({ query: BUDGET_LINES, cookie, variables: { editionId: edition.id } });
    expect(errors).toBeUndefined();
    return Object.fromEntries(
      data!.budgetLines.map(({ name, realCost }) => [name, realCost ?? 0]),
    );
  }

  return {
    edition,
    passSamedi,
    passWeekend,
    synchronize,
    getOrders: () => getOrders(cookie, edition.id),
    getSales,
    getRealCosts,
    closeEdition: async () => {
      const { errors } = await closeEdition(cookie, edition.id);
      expect(errors).toBeUndefined();
    },
  };
}
