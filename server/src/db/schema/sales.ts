import { drizzleSilk } from "@gqloom/drizzle";
import { InferSelectModel } from "drizzle-orm";
import {
  integer,
  numeric,
  pgTable,
  smallint,
  text,
  timestamp,
} from "drizzle-orm/pg-core";
import { user } from "./auth.js";
import { budgetLinesTable } from "./budget-lines.js";
import { ordersTable } from "./orders.js";

export type Sale = InferSelectModel<typeof salesTable>;

export const salesTable = drizzleSilk(
  pgTable("sales", {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    quantity: smallint().notNull().default(0),
    executedAt: timestamp().notNull().defaultNow(),
    budgetLineId: integer()
      .notNull()
      .references(() => budgetLinesTable.id),
    orderId: integer()
      .notNull()
      .references(() => ordersTable.id, { onDelete: "cascade" }),
    helloAssoSaleItemId: integer().unique(),
    unitPrice: numeric("unitPrice", {
      precision: 10,
      scale: 2,
    }).notNull(),
    /** Date d'annulation : une vente annulée ne compte plus dans le réel. */
    cancelledAt: timestamp(),
    /** Auteur de l'annulation, absent pour une annulation venue de HelloAsso. */
    cancelledById: text().references(() => user.id),
  }),
);
