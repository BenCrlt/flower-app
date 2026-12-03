import { eq } from "drizzle-orm";
import { db } from "../../../db/index.js";
import { OrderOrigin, orderOriginsTable } from "../../../db/schema/index.js";

export const HELLO_ASSO_ORIGIN_NAME = "HelloAsso";

function findHelloAssoOrigin(): Promise<OrderOrigin | undefined> {
  return db.query.orderOriginsTable.findFirst({
    where: eq(orderOriginsTable.name, HELLO_ASSO_ORIGIN_NAME),
  });
}

/**
 * Origine « HelloAsso », créée au premier besoin. Sûre en concurrence : si deux
 * synchronisations parallèles la créent en même temps, la seconde réutilise
 * celle de la première (le nom est unique).
 */
export async function getHelloAssoOrigin(): Promise<OrderOrigin> {
  const existingOrigin = await findHelloAssoOrigin();
  if (existingOrigin) {
    return existingOrigin;
  }

  await db
    .insert(orderOriginsTable)
    .values({ name: HELLO_ASSO_ORIGIN_NAME })
    .onConflictDoNothing({ target: orderOriginsTable.name });

  const helloAssoOrigin = await findHelloAssoOrigin();
  if (!helloAssoOrigin) {
    throw new Error("[HelloAsso] getHelloAssoOrigin: Failed to create origin");
  }

  return helloAssoOrigin;
}
