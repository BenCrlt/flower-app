import { and, eq, inArray, isNull } from "drizzle-orm";
import _ from "lodash";
import z from "zod";
import { db } from "../../../db/index.js";
import {
  BudgetLine,
  budgetLinesTable,
  editionsTable,
  helloAssoConfigTable,
  ordersTable,
  Sale,
  salesTable,
} from "../../../db/schema/index.js";
import {
  markSalesAsCancelled,
  Transaction,
} from "../../sale/utils/markSalesAsCancelled.js";
import { HelloAssoApi } from "../api/index.js";
import { isItemCancelled } from "./isItemCancelled.js";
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
      return budgetLine
        ? [{ item, budgetLine, cancelled: isItemCancelled(order, item) }]
        : [];
    });
    return mappedItems.length ? [{ order, mappedItems }] : [];
  });

  if (!ordersToImport.length) {
    return [];
  }

  const origin = await getHelloAssoOrigin();
  const synchronizedAt = new Date();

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

    // Rien n'est importé dans une édition clôturée. L'édition est verrouillée
    // (FOR SHARE) pour qu'une clôture concurrente ne s'intercale pas entre le
    // contrôle et l'écriture.
    const [edition] = await tx
      .select()
      .from(editionsTable)
      .where(eq(editionsTable.id, config.editionId))
      .for("share");
    if (!edition?.active) {
      await warnOrdersIgnoredInClosedEdition(
        tx,
        edition?.name,
        ordersToImport.map(({ order }) => order.id),
      );
    } else {
      await tx
        .insert(ordersTable)
        .values(ordersToCreate)
        .onConflictDoNothing({ target: [ordersTable.helloAssoOrderId] });
    }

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

      // Un article déjà remboursé ou annulé est importé en vente annulée,
      // sans auteur : il ne compte jamais dans le réel.
      return mappedItems.map(({ item, budgetLine, cancelled }) => ({
        helloAssoSaleItemId: item.id,
        quantity: 1,
        executedAt: new Date(order.date),
        budgetLineId: budgetLine.id,
        unitPrice: getPaidUnitPrice(item.amount, budgetLine),
        orderId,
        cancelledAt: cancelled ? synchronizedAt : null,
        cancelledById: null,
      }));
    });

    const createdSales =
      edition?.active && salesToCreate.length
        ? await tx
            .insert(salesTable)
            .values(salesToCreate)
            .onConflictDoNothing({ target: [salesTable.helloAssoSaleItemId] })
            .returning()
        : [];

    await cancelSalesOfCancelledItems(
      tx,
      ordersToImport.flatMap(({ mappedItems }) =>
        mappedItems
          .filter(({ cancelled }) => cancelled)
          .map(({ item }) => item.id),
      ),
      synchronizedAt,
    );

    return createdSales;
  });
}

/** Signale dans les logs les nouvelles commandes non importées. */
async function warnOrdersIgnoredInClosedEdition(
  tx: Transaction,
  editionName: string | undefined,
  helloAssoOrderIds: number[],
): Promise<void> {
  const knownOrders = await tx
    .select({ helloAssoOrderId: ordersTable.helloAssoOrderId })
    .from(ordersTable)
    .where(inArray(ordersTable.helloAssoOrderId, helloAssoOrderIds));
  const knownOrderIds = new Set(
    knownOrders.map((order) => order.helloAssoOrderId),
  );

  for (const helloAssoOrderId of helloAssoOrderIds) {
    if (!knownOrderIds.has(helloAssoOrderId)) {
      console.warn(
        `[HelloAsso] SynchroOrders: commande ignorée sur l'édition clôturée « ${editionName} » (commande HelloAsso ${helloAssoOrderId})`,
      );
    }
  }
}

/**
 * Répercute les remboursements et annulations HelloAsso sur les ventes :
 * elles passent en ventes annulées, sans auteur. Une vente d'une édition
 * clôturée n'est pas modifiée : le remboursement est ignoré et signalé dans
 * les logs. L'édition est verrouillée (FOR SHARE) pour qu'une clôture
 * concurrente ne s'intercale pas entre le contrôle et l'écriture.
 */
async function cancelSalesOfCancelledItems(
  tx: Transaction,
  cancelledItemIds: number[],
  cancelledAt: Date,
): Promise<void> {
  if (!cancelledItemIds.length) {
    return;
  }

  const sales = await tx
    .select({
      id: salesTable.id,
      helloAssoSaleItemId: salesTable.helloAssoSaleItemId,
      helloAssoOrderId: ordersTable.helloAssoOrderId,
      editionName: editionsTable.name,
      editionActive: editionsTable.active,
    })
    .from(salesTable)
    .innerJoin(ordersTable, eq(salesTable.orderId, ordersTable.id))
    .innerJoin(editionsTable, eq(ordersTable.editionId, editionsTable.id))
    .where(
      and(
        inArray(salesTable.helloAssoSaleItemId, cancelledItemIds),
        isNull(salesTable.cancelledAt),
      ),
    )
    .for("share", { of: editionsTable });

  const [salesToCancel, salesOfClosedEditions] = _.partition(
    sales,
    (sale) => sale.editionActive,
  );

  for (const sale of salesOfClosedEditions) {
    console.warn(
      `[HelloAsso] SynchroOrders: remboursement ignoré sur l'édition clôturée « ${sale.editionName} » (commande HelloAsso ${sale.helloAssoOrderId}, article ${sale.helloAssoSaleItemId})`,
    );
  }

  await markSalesAsCancelled(
    tx,
    salesToCancel.map((sale) => sale.id),
    { cancelledById: null, cancelledAt },
  );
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
