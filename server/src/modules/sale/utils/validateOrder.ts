import { eq, inArray } from "drizzle-orm";
import z from "zod";
import { db } from "../../../db/index.js";
import {
  BudgetLine,
  budgetLinesTable,
} from "../../../db/schema/budget-lines.js";
import { editionsTable } from "../../../db/schema/editions.js";
import { orderOriginBudgetLinesTable } from "../../../db/schema/order-origin-budget-lines.js";
import { orderOriginsTable } from "../../../db/schema/order-origins.js";
import { Order, ordersTable } from "../../../db/schema/orders.js";
import { salesTable } from "../../../db/schema/sales.js";
import { AppGraphQLContext } from "../../graphql/context.js";

const saleUnitPriceSchema = z.number().min(0.01).max(500);

export const validateOrderInput = z.object({
  editionId: z.number(),
  originId: z.number(),
  paymentMethod: z.enum(["cash", "card"]),
  sales: z.array(
    z.object({
      budgetLineId: z.number(),
      quantity: z.number().int().min(1),
      unitPrice: saleUnitPriceSchema.optional(),
    }),
  ),
});

export type ValidateOrderInput = z.infer<typeof validateOrderInput>;

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * Contrôles d'encaissement. Exécutés dans la transaction qui écrit la
 * commande : l'édition est verrouillée (FOR SHARE) pour qu'une clôture
 * concurrente ne puisse pas s'intercaler entre le contrôle et l'écriture.
 * Renvoie les lignes budgétaires des ventes, indexées par id.
 */
async function assertOrderIsValid(
  tx: Transaction,
  { editionId, originId, sales }: ValidateOrderInput,
): Promise<Map<number, BudgetLine>> {
  if (sales.length === 0) {
    throw new Error("Commande vide : au moins une vente est requise");
  }

  const [edition] = await tx
    .select()
    .from(editionsTable)
    .where(eq(editionsTable.id, editionId))
    .for("share");
  if (!edition) {
    throw new Error(`Édition introuvable : ${editionId}`);
  }
  if (!edition.active) {
    throw new Error(`Édition clôturée : ${edition.name}`);
  }

  const [origin] = await tx
    .select()
    .from(orderOriginsTable)
    .where(eq(orderOriginsTable.id, originId));
  if (!origin) {
    throw new Error(`Origine introuvable : ${originId}`);
  }
  const originLinks = await tx
    .select({ budgetLineId: orderOriginBudgetLinesTable.budgetLineId })
    .from(orderOriginBudgetLinesTable)
    .where(eq(orderOriginBudgetLinesTable.orderOriginId, originId));
  const originBudgetLineIds = new Set(
    originLinks.map((link) => link.budgetLineId),
  );

  const budgetLineIds = [...new Set(sales.map((sale) => sale.budgetLineId))];
  const budgetLines = await tx
    .select()
    .from(budgetLinesTable)
    .where(inArray(budgetLinesTable.id, budgetLineIds));
  const budgetLineById = new Map(budgetLines.map((line) => [line.id, line]));

  for (const sale of sales) {
    const budgetLine = budgetLineById.get(sale.budgetLineId);
    if (!budgetLine) {
      throw new Error(`Ligne budget introuvable : ${sale.budgetLineId}`);
    }

    if (budgetLine.editionId !== editionId) {
      throw new Error(
        `Ligne budgétaire d'une autre édition : ${budgetLine.name}`,
      );
    }

    if (budgetLine.lineType !== "income") {
      throw new Error(
        `Vente interdite sur une ligne de dépense : ${budgetLine.name}`,
      );
    }

    if (!originBudgetLineIds.has(budgetLine.id)) {
      throw new Error(
        `Ligne budgétaire non rattachée à l'origine ${origin.name} : ${budgetLine.name}`,
      );
    }

    if (budgetLine.isFreePrice) {
      if (sale.unitPrice === undefined) {
        throw new Error(
          `Montant requis pour le produit à prix libre : ${budgetLine.name}`,
        );
      }
      if (sale.quantity !== 1) {
        throw new Error(
          `Quantité invalide pour le produit à prix libre : ${budgetLine.name}`,
        );
      }
    } else if (sale.unitPrice !== undefined) {
      throw new Error(
        `Montant personnalisé interdit pour : ${budgetLine.name}`,
      );
    }
  }

  return budgetLineById;
}

export async function validateOrder(
  input: ValidateOrderInput,
  context: AppGraphQLContext,
): Promise<Order | null> {
  const { editionId, originId, paymentMethod, sales } = input;
  const authorId = context.authSession.user.id;

  const newOrder = await db.transaction(async (tx) => {
    const budgetLineById = await assertOrderIsValid(tx, input);

    const [insertedOrder] = await tx
      .insert(ordersTable)
      .values({
        editionId,
        originId,
        authorId,
        paymentMethod,
      })
      .returning();

    if (!insertedOrder) {
      return null;
    }

    const salesToCreate = sales.map((sale) => ({
      budgetLineId: sale.budgetLineId,
      quantity: sale.quantity,
      orderId: insertedOrder.id,
      unitPrice:
        sale.unitPrice !== undefined
          ? sale.unitPrice.toString()
          : budgetLineById.get(sale.budgetLineId)!.estimatedUnitPrice,
    }));

    await tx.insert(salesTable).values(salesToCreate);

    return insertedOrder;
  });
  return newOrder;
}
