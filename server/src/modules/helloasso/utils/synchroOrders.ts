import { eq, inArray } from "drizzle-orm";
import _ from "lodash";
import z from "zod";
import { db } from "../../../db/index.js";
import {
  BudgetLine,
  budgetLinesTable,
  helloAssoConfigTable,
  ordersTable,
  Sale,
  salesTable,
} from "../../../db/schema/index.js";
import { HelloAssoApi } from "../api/index.js";
import { getHelloAssoOrigin } from "./utils.js";

export const synchroOrdersInput = z.object({
  helloAssoConfigId: z.number().min(1),
  from: z.string(),
  to: z.string(),
});

export async function synchroOrders({
  helloAssoConfigId,
  from,
  to,
}: z.infer<typeof synchroOrdersInput>): Promise<Sale[]> {
  const helloAssoApi = new HelloAssoApi();

  const config = await db.query.helloAssoConfigTable.findFirst({
    where: eq(helloAssoConfigTable.id, helloAssoConfigId),
  });

  if (!config) {
    throw new Error("[HelloAsso] SynchroOrders: Config not found");
  }

  const formOrders = await helloAssoApi.getFormOrders(
    config.formSlug,
    from,
    to,
  );

  const tierIds = _.uniq(
    _.compact(
      formOrders.flatMap(
        (order) => order.items?.map((item) => item.tierId) ?? [],
      ),
    ),
  );

  if (!tierIds.length) {
    return [];
  }

  const budgetLinesByHelloAssoProductId = await db.query.budgetLinesTable
    .findMany({
      where: inArray(budgetLinesTable.helloAssoProductId, tierIds),
    })
    .then((rows) =>
      rows.reduce((map, row) => {
        if (row.helloAssoProductId) {
          map.set(row.helloAssoProductId, row);
        }
        return map;
      }, new Map<number, BudgetLine>()),
    );

  // Seuls les articles dont le tarif est rattaché à une ligne budgétaire
  // deviennent des ventes, et une commande sans aucun article rattaché n'est
  // pas importée : la synchronisation ne crée jamais de commande vide.
  const ordersToImport = formOrders.flatMap((order) => {
    const mappedItems = (order.items ?? []).flatMap((item) => {
      const budgetLine = item.tierId
        ? budgetLinesByHelloAssoProductId.get(item.tierId)
        : undefined;
      return budgetLine ? [{ item, budgetLine }] : [];
    });
    return mappedItems.length ? [{ order, mappedItems }] : [];
  });

  if (!ordersToImport.length) {
    return [];
  }

  const origin = await getHelloAssoOrigin();

  return db.transaction(async (tx) => {
    const ordersToCreate = ordersToImport.map(({ order }) => ({
      helloAssoOrderId: order.id,
      executedAt: new Date(order.date),
      editionId: config.editionId,
      payerFirstName: order.payer?.firstName ?? null,
      payerLastName: order.payer?.lastName ?? null,
      payerEmail: order.payer?.email ?? null,
      originId: origin.id,
      paymentMethod: "card",
    }));

    await tx
      .insert(ordersTable)
      .values(ordersToCreate)
      .onConflictDoNothing({ target: [ordersTable.helloAssoOrderId] });

    const persistedOrders = await tx.query.ordersTable.findMany({
      where: inArray(
        ordersTable.helloAssoOrderId,
        ordersToImport.map(({ order }) => order.id),
      ),
      columns: {
        id: true,
        helloAssoOrderId: true,
      },
    });

    const orderIdByHelloAssoOrderId = new Map<number, number>(
      persistedOrders.flatMap((order) =>
        order.helloAssoOrderId ? [[order.helloAssoOrderId, order.id]] : [],
      ),
    );

    const salesToCreate = ordersToImport.flatMap(({ order, mappedItems }) => {
      const orderId = orderIdByHelloAssoOrderId.get(order.id);
      if (!orderId) {
        return [];
      }

      return mappedItems.map(({ item, budgetLine }) => ({
        helloAssoSaleItemId: item.id,
        quantity: 1,
        executedAt: new Date(order.date),
        budgetLineId: budgetLine.id,
        unitPrice: getPaidUnitPrice(item.amount, budgetLine),
        orderId,
      }));
    });

    if (!salesToCreate.length) {
      return [];
    }

    return tx
      .insert(salesTable)
      .values(salesToCreate)
      .onConflictDoNothing({ target: [salesTable.helloAssoSaleItemId] })
      .returning();
  });
}

/**
 * Prix de vente d'un article HelloAsso : le montant réellement payé
 * (`item.amount`, en centimes, après code promo), converti en euros. Le prix
 * estimé de la ligne ne sert que si HelloAsso n'a renvoyé aucun montant.
 */
function getPaidUnitPrice(
  amountInCents: number | undefined,
  budgetLine: BudgetLine,
): string {
  if (amountInCents === undefined) {
    return budgetLine.estimatedUnitPrice;
  }
  return centsToEuros(amountInCents);
}

/** Conversion exacte, sans flottant : 1999 → "19.99", 500 → "5.00". */
function centsToEuros(amountInCents: number): string {
  if (!Number.isInteger(amountInCents)) {
    throw new Error(
      `[HelloAsso] SynchroOrders: invalid amount in cents ${amountInCents}`,
    );
  }
  const sign = amountInCents < 0 ? "-" : "";
  const absolute = Math.abs(amountInCents);
  const euros = Math.floor(absolute / 100);
  const cents = String(absolute % 100).padStart(2, "0");
  return `${sign}${euros}.${cents}`;
}
