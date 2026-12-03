import { EditionCard } from "@/features/settings/components/edition/card";
import {
  GetEditionsDocument,
  UpdateEditionDocument,
  type UpdateEditionMutationVariables,
} from "@/generated/graphql";
import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { anEdition } from "../utils/factories";
import { mockGraphQLMutation, mockGraphQLQuery } from "../utils/msw";
import { renderScreen } from "../utils/render";

describe("Solde d'ouverture de l'édition", () => {
  it("affiche et enregistre le solde d'ouverture avec ses centimes", async () => {
    const edition = anEdition({
      id: 3,
      startDate: "2026-06-12T16:00:00.000Z",
      endDate: "2026-06-14T10:00:00.000Z",
      openingBalance: 1234.49,
    });
    mockGraphQLQuery(GetEditionsDocument, { editions: [edition] });
    let sent: UpdateEditionMutationVariables | undefined;
    mockGraphQLMutation(UpdateEditionDocument, (variables) => {
      sent = variables;
      return {
        updateEdition: {
          id: edition.id,
          name: edition.name,
          startDate: edition.startDate,
          endDate: edition.endDate,
          openingBalance: variables.openingBalance ?? 0,
        },
      };
    });

    const { user } = renderScreen(<EditionCard />);

    const openingBalance = await screen.findByLabelText("Solde initial");
    expect(openingBalance).toHaveValue(1234.49);

    await user.clear(openingBalance);
    await user.type(openingBalance, "99.99");
    // happy-dom voit à tort 99.99 comme hors du pas de 0.01 (calcul en
    // flottant) et bloquerait le clic sur « Enregistrer » : un navigateur
    // l'accepte. On soumet donc le formulaire directement.
    fireEvent.submit(screen.getByRole("button", { name: "Enregistrer" }));

    await expect.poll(() => sent?.openingBalance).toBe(99.99);
  });
});
