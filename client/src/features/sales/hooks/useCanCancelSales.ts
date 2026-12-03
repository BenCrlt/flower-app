import { useEdition } from "@/features/edition/EditionContext";
import { authClient } from "@/lib/auth-client";

/**
 * Seul un administrateur peut annuler à la main une vente de caisse, et
 * jamais sur une édition clôturée. (Les ventes HelloAsso sont exclues au
 * niveau de chaque commande.)
 */
export function useCanCancelSales(): boolean {
  const { data: session } = authClient.useSession();
  const { edition, editions } = useEdition();
  // L'édition sélectionnée vient du localStorage : son état peut être périmé.
  const isEditionActive =
    editions.find(({ id }) => id === edition.id)?.active ?? edition.active;

  return session?.user?.role === "admin" && isEditionActive;
}
