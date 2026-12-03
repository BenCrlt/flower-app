import { eq } from "drizzle-orm";
import { db } from "../../src/db/index.js";
import {
  budgetCategoriesTable,
  budgetLinesTable,
  editionsTable,
  helloAssoConfigTable,
  invoicesTable,
  orderOriginBudgetLinesTable,
  orderOriginsTable,
  ordersTable,
  paymentsTable,
  salesTable,
  user,
  vendorsTable,
  type BudgetLine,
  type Edition,
  type HelloAssoConfig,
  type Invoice,
  type Order,
  type OrderOrigin,
  type Vendor,
} from "../../src/db/schema/index.js";
import { auth } from "../../src/utils/auth.js";

// Factories explicites : chaque test crée lui-même ce dont il dépend.
// Les valeurs par défaut sont minimales, les tests surchargent ce qui compte.

let sequence = 0;
function nextId(): number {
  sequence += 1;
  return sequence;
}

export async function createEdition(
  overrides: Partial<typeof editionsTable.$inferInsert> = {},
): Promise<Edition> {
  const [edition] = await db
    .insert(editionsTable)
    .values({
      name: `Édition ${nextId()}`,
      startDate: new Date("2026-06-27T16:00:00+02:00"),
      endDate: new Date("2026-06-28T12:00:00+02:00"),
      active: true,
      ...overrides,
    })
    .returning();
  return edition!;
}

export type CreateBudgetLineInput = Partial<
  typeof budgetLinesTable.$inferInsert
> & { editionId: number };

/** Ligne budgétaire de recette par défaut, avec sa catégorie si non fournie. */
export async function createBudgetLine({
  budgetCategoryId,
  ...overrides
}: CreateBudgetLineInput): Promise<BudgetLine> {
  const categoryId = budgetCategoryId ?? (await createBudgetCategory()).id;
  const [budgetLine] = await db
    .insert(budgetLinesTable)
    .values({
      name: `Ligne ${nextId()}`,
      lineType: "income",
      estimatedQuantity: 1,
      estimatedUnitPrice: "10.00",
      budgetCategoryId: categoryId,
      ...overrides,
    })
    .returning();
  return budgetLine!;
}

export async function createBudgetCategory(
  overrides: Partial<typeof budgetCategoriesTable.$inferInsert> = {},
) {
  const [category] = await db
    .insert(budgetCategoriesTable)
    .values({ name: `Catégorie ${nextId()}`, color: "#000000", ...overrides })
    .returning();
  return category!;
}

export type CreateOriginInput = Partial<
  typeof orderOriginsTable.$inferInsert
> & {
  /** Lignes budgétaires rattachées à l'origine. */
  budgetLineIds?: number[];
};

export async function createOrigin({
  budgetLineIds = [],
  ...overrides
}: CreateOriginInput = {}): Promise<OrderOrigin> {
  const [origin] = await db
    .insert(orderOriginsTable)
    .values({ name: `Origine ${nextId()}`, isPhysical: true, ...overrides })
    .returning();
  if (budgetLineIds.length > 0) {
    await db.insert(orderOriginBudgetLinesTable).values(
      budgetLineIds.map((budgetLineId) => ({
        orderOriginId: origin!.id,
        budgetLineId,
      })),
    );
  }
  return origin!;
}

export type TestUser = {
  id: string;
  username: string;
  password: string;
  role: "user" | "admin";
};

/** Utilisateur Better Auth (mot de passe de 6 caractères, imposé par l'app). */
export async function createUser({
  role = "user",
}: { role?: "user" | "admin" } = {}): Promise<TestUser> {
  const username = `user${nextId()}`;
  const password = "123456";
  const created = await auth.api.createUser({
    body: {
      email: `${username}@flower.test`,
      password,
      name: username,
      role,
    },
  });
  await db.update(user).set({ username }).where(eq(user.id, created.user.id));
  return { id: created.user.id, username, password, role };
}

export async function createHelloAssoConfig({
  editionId,
  formSlug = "flower-music-festival",
}: {
  editionId: number;
  formSlug?: string;
}): Promise<HelloAssoConfig> {
  const [config] = await db
    .insert(helloAssoConfigTable)
    .values({ editionId, formSlug })
    .returning();
  return config!;
}

export type CreateOrderInput = Partial<typeof ordersTable.$inferInsert> & {
  editionId: number;
  /** Ventes de la commande, avec leur prix de vente. */
  sales: {
    budgetLineId: number;
    quantity: number;
    unitPrice: string;
    helloAssoSaleItemId?: number;
  }[];
};

/**
 * Commande de caisse enregistrée directement en base, avec ses ventes.
 * L'origine est créée si elle n'est pas fournie.
 */
export async function createOrder({
  sales,
  originId,
  ...overrides
}: CreateOrderInput): Promise<Order> {
  const orderOriginId = originId ?? (await createOrigin()).id;
  const [order] = await db
    .insert(ordersTable)
    .values({ originId: orderOriginId, paymentMethod: "cash", ...overrides })
    .returning();
  if (sales.length > 0) {
    await db
      .insert(salesTable)
      .values(sales.map((sale) => ({ ...sale, orderId: order!.id })));
  }
  return order!;
}

export async function createVendor(
  overrides: Partial<typeof vendorsTable.$inferInsert> = {},
): Promise<Vendor> {
  const [vendor] = await db
    .insert(vendorsTable)
    .values({ name: `Fournisseur ${nextId()}`, ...overrides })
    .returning();
  return vendor!;
}

export type CreateInvoiceInput = Partial<typeof invoicesTable.$inferInsert> & {
  editionId: number;
  authorId: string;
  /** Paiements de la facture, chacun sur une ligne budgétaire de dépense. */
  payments?: { budgetLineId: number; quantity: number; unitPrice: string }[];
};

/**
 * Facture fournisseur (payée par défaut) avec ses paiements. Le fournisseur
 * est créé s'il n'est pas fourni.
 */
export async function createInvoice({
  payments = [],
  vendorId,
  ...overrides
}: CreateInvoiceInput): Promise<Invoice> {
  const invoiceVendorId = vendorId ?? (await createVendor()).id;
  const [invoice] = await db
    .insert(invoicesTable)
    .values({
      name: `Facture ${nextId()}`,
      vendorId: invoiceVendorId,
      status: "PAID",
      ...overrides,
    })
    .returning();
  if (payments.length > 0) {
    await db.insert(paymentsTable).values(
      payments.map((payment) => ({
        ...payment,
        invoiceId: invoice!.id,
        editionId: invoice!.editionId,
      })),
    );
  }
  return invoice!;
}
