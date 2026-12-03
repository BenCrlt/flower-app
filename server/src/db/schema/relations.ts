import { relations } from "drizzle-orm";
import { user } from "./auth.js";
import { budgetCategoriesTable } from "./budget-categories.js";
import { budgetLinesTable } from "./budget-lines.js";
import { editionsTable } from "./editions.js";
import { googleDriveConfigTable } from "./google-drive-config.js";
import { invoiceFilesTable } from "./invoice-files.js";
import { invoicesTable } from "./invoices.js";
import { orderOriginBudgetLinesTable } from "./order-origin-budget-lines.js";
import { orderOriginsTable } from "./order-origins.js";
import { ordersTable } from "./orders.js";
import { paymentsTable } from "./payments.js";
import { salesTable } from "./sales.js";
import { vendorsTable } from "./vendors.js";

export const budgetCategoriesRelations = relations(
  budgetCategoriesTable,
  ({ many }) => ({
    budgetLines: many(budgetLinesTable),
  }),
);

export const budgetLinesRelations = relations(
  budgetLinesTable,
  ({ one, many }) => ({
    budgetCategory: one(budgetCategoriesTable, {
      fields: [budgetLinesTable.budgetCategoryId],
      references: [budgetCategoriesTable.id],
    }),
    edition: one(editionsTable, {
      fields: [budgetLinesTable.editionId],
      references: [editionsTable.id],
    }),
    sales: many(salesTable),
    payments: many(paymentsTable),
    orderOriginBudgetLines: many(orderOriginBudgetLinesTable),
  }),
);

export const editionsRelations = relations(editionsTable, ({ many, one }) => ({
  budgetLines: many(budgetLinesTable),
  sales: many(salesTable),
  payments: many(paymentsTable),
  invoices: many(invoicesTable),
  googleDriveConfig: one(googleDriveConfigTable),
}));

export const paymentsRelations = relations(paymentsTable, ({ one }) => ({
  edition: one(editionsTable, {
    fields: [paymentsTable.editionId],
    references: [editionsTable.id],
  }),
  budgetLine: one(budgetLinesTable, {
    fields: [paymentsTable.budgetLineId],
    references: [budgetLinesTable.id],
  }),
  invoice: one(invoicesTable, {
    fields: [paymentsTable.invoiceId],
    references: [invoicesTable.id],
  }),
}));

export const invoicesRelations = relations(invoicesTable, ({ one, many }) => ({
  edition: one(editionsTable, {
    fields: [invoicesTable.editionId],
    references: [editionsTable.id],
  }),
  vendor: one(vendorsTable, {
    fields: [invoicesTable.vendorId],
    references: [vendorsTable.id],
  }),
  author: one(user, {
    fields: [invoicesTable.authorId],
    references: [user.id],
  }),
  payments: many(paymentsTable),
  invoiceFiles: many(invoiceFilesTable),
}));

export const invoiceFilesRelations = relations(
  invoiceFilesTable,
  ({ one }) => ({
    invoice: one(invoicesTable, {
      fields: [invoiceFilesTable.invoiceId],
      references: [invoicesTable.id],
    }),
    uploadedBy: one(user, {
      fields: [invoiceFilesTable.uploadedById],
      references: [user.id],
    }),
  }),
);

export const googleDriveConfigRelations = relations(
  googleDriveConfigTable,
  ({ one }) => ({
    edition: one(editionsTable, {
      fields: [googleDriveConfigTable.editionId],
      references: [editionsTable.id],
    }),
    connectedBy: one(user, {
      fields: [googleDriveConfigTable.connectedById],
      references: [user.id],
    }),
  }),
);

export const salesRelations = relations(salesTable, ({ one }) => ({
  budgetLine: one(budgetLinesTable, {
    fields: [salesTable.budgetLineId],
    references: [budgetLinesTable.id],
  }),
  order: one(ordersTable, {
    fields: [salesTable.orderId],
    references: [ordersTable.id],
  }),
}));

export const ordersRelations = relations(ordersTable, ({ one, many }) => ({
  edition: one(editionsTable, {
    fields: [ordersTable.editionId],
    references: [editionsTable.id],
  }),
  author: one(user, {
    fields: [ordersTable.authorId],
    references: [user.id],
  }),
  sales: many(salesTable),
  origin: one(orderOriginsTable, {
    fields: [ordersTable.originId],
    references: [orderOriginsTable.id],
  }),
}));

export const usersRelations = relations(user, ({ many }) => ({
  sales: many(salesTable),
  payments: many(paymentsTable),
  invoices: many(invoicesTable),
}));

export const vendorsRelations = relations(vendorsTable, ({ many }) => ({
  invoices: many(invoicesTable),
}));

export const orderOriginsRelations = relations(
  orderOriginsTable,
  ({ many }) => ({
    orders: many(ordersTable),
    orderOriginBudgetLines: many(orderOriginBudgetLinesTable),
  }),
);

export const orderOriginBudgetLinesRelations = relations(
  orderOriginBudgetLinesTable,
  ({ one }) => ({
    orderOrigin: one(orderOriginsTable, {
      fields: [orderOriginBudgetLinesTable.orderOriginId],
      references: [orderOriginsTable.id],
    }),
    budgetLine: one(budgetLinesTable, {
      fields: [orderOriginBudgetLinesTable.budgetLineId],
      references: [budgetLinesTable.id],
    }),
  }),
);
