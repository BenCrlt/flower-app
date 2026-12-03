import { eq } from "drizzle-orm";
import { Transaction } from "../../../db/index.js";
import { Edition, editionsTable } from "../../../db/schema/index.js";

/**
 * Verrouille l'édition en lecture partagée (FOR SHARE) jusqu'à la fin de
 * `tx`. Une écriture qui dépend de l'état de l'édition (encaissement,
 * annulation, import HelloAsso) prend ce verrou : la clôture, qui verrouille
 * l'édition FOR UPDATE, ne peut pas s'intercaler entre le contrôle et
 * l'écriture, et attend la fin de la transaction pour calculer son solde.
 */
export async function lockEditionForShare(
  tx: Transaction,
  editionId: number,
): Promise<Edition | undefined> {
  const [edition] = await tx
    .select()
    .from(editionsTable)
    .where(eq(editionsTable.id, editionId))
    .for("share");
  return edition;
}

/**
 * `lockEditionForShare`, puis refuse l'écriture si l'édition est introuvable
 * ou clôturée. `closedEditionError` donne le message du refus.
 */
export async function lockActiveEdition(
  tx: Transaction,
  editionId: number,
  closedEditionError: (edition: Edition) => string = (edition) =>
    `Édition clôturée : ${edition.name}`,
): Promise<Edition> {
  const edition = await lockEditionForShare(tx, editionId);
  if (!edition) {
    throw new Error(`Édition introuvable : ${editionId}`);
  }
  if (!edition.active) {
    throw new Error(closedEditionError(edition));
  }
  return edition;
}
