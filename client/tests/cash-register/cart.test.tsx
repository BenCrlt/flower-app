import { CashRegister } from "@/features/cash-register";
import { CashRegisterContextProvider } from "@/features/cash-register/component/cash-register-context-provider";
import {
  GetEditionsDocument,
  GetOrderOriginDocument,
  GetOrderOriginsDocument,
  GetSumUpConfigDocument,
  ValidateOrderDocument,
  ValidateOrderMutationVariables,
  ValidateOrderPaymentMethodInput,
} from "@/generated/graphql";
import { openPaymentSwitchLink } from "@/lib/payment-switch";
import { screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  aCashRegisterProduct,
  anEdition,
  anOrderOrigin,
} from "../utils/factories";
import {
  mockGraphQLMutation,
  mockGraphQLMutationError,
  mockGraphQLQuery,
} from "../utils/msw";
import { renderScreen } from "../utils/render";

// Card payments hand over to the SumUp app (a navigation away from the page).
vi.mock("@/lib/payment-switch", () => ({ openPaymentSwitchLink: vi.fn() }));

const bar = anOrderOrigin({
  id: 1,
  name: "Bar",
  budgetLines: [
    aCashRegisterProduct({ id: 10, name: "Bière", estimatedUnitPrice: "3" }),
    aCashRegisterProduct({ id: 11, name: "Soft", estimatedUnitPrice: "2.5" }),
    aCashRegisterProduct({
      id: 12,
      name: "Don libre",
      estimatedUnitPrice: "0",
      isFreePrice: true,
    }),
  ],
});

const ticketOffice = anOrderOrigin({
  id: 2,
  name: "Billetterie",
  budgetLines: [
    aCashRegisterProduct({
      id: 20,
      name: "Billet samedi",
      estimatedUnitPrice: "25",
      category: { id: 2, name: "Billets", color: "#16a34a", isUsed: true },
    }),
  ],
});

function renderCashRegister() {
  return renderScreen(
    <CashRegisterContextProvider>
      <CashRegister />
    </CashRegisterContextProvider>,
  );
}

/** Opens the cash register and picks a point of sale, as a volunteer does. */
async function openCashRegister(originName = "Bar") {
  const rendered = renderCashRegister();
  const dialog = await screen.findByRole("dialog", {
    name: "Sélectionnez un point de vente",
  });
  await rendered.user.click(await within(dialog).findByText(originName));
  await waitFor(() => expect(dialog).not.toBeInTheDocument());

  return rendered;
}

/** Reads the cart total the way the volunteer sees it. */
async function expectCartTotal(expected: string) {
  const cart = await screen.findByRole("region", { name: "Panier en cours" });
  await waitFor(() => {
    const total = within(cart).getByRole("definition");
    // Intl uses (narrow) no-break spaces: normalise them for readability.
    expect(total.textContent?.replace(/\s/g, " ")).toBe(expected);
  });
}

describe("Panier de la caisse", () => {
  beforeEach(() => {
    mockGraphQLQuery(GetEditionsDocument, { editions: [anEdition()] });
    mockGraphQLQuery(GetSumUpConfigDocument, {
      sumUpConfig: { affiliateKey: "affiliate-key", appId: "app-id" },
    });
    mockGraphQLQuery(GetOrderOriginsDocument, {
      orderOrigins: [bar, ticketOffice],
    });
    mockGraphQLQuery(GetOrderOriginDocument, ({ id }) => ({
      orderOrigin: [bar, ticketOffice].find((origin) => origin.id === id),
    }));
  });

  it("met à jour le total quand on ajoute un produit", async () => {
    const { user } = await openCashRegister();
    await expectCartTotal("0,00 €");

    await user.click(
      await screen.findByRole("button", { name: "Ajouter Bière" }),
    );
    await expectCartTotal("3,00 €");

    await user.click(screen.getByRole("button", { name: "Ajouter Soft" }));
    await expectCartTotal("5,50 €");
  });

  it("met à jour le total quand on augmente ou diminue une quantité", async () => {
    const { user } = await openCashRegister();
    const addBeer = await screen.findByRole("button", {
      name: "Ajouter Bière",
    });
    const removeBeer = screen.getByRole("button", { name: "Retirer Bière" });

    await user.click(addBeer);
    await user.click(addBeer);
    await user.click(addBeer);
    await expectCartTotal("9,00 €");

    await user.click(removeBeer);
    await expectCartTotal("6,00 €");

    await user.click(removeBeer);
    await user.click(removeBeer);
    await expectCartTotal("0,00 €");
    expect(
      screen.getByText("Aucun article dans le panier pour le moment."),
    ).toBeInTheDocument();
  });

  it("demande le montant d'un produit à prix libre avant de l'ajouter", async () => {
    const { user } = await openCashRegister();

    // Dismissing the amount sheet adds nothing.
    await user.click(await screen.findByText("Don libre"));
    const dismissedSheet = await screen.findByRole("dialog", {
      name: "Don libre",
    });
    await user.keyboard("{Escape}");
    await waitFor(() => expect(dismissedSheet).not.toBeInTheDocument());
    await expectCartTotal("0,00 €");

    await user.click(screen.getByText("Don libre"));
    const amountSheet = await screen.findByRole("dialog", {
      name: "Don libre",
    });
    const confirm = within(amountSheet).getByRole("button", {
      name: /Ajouter au panier/,
    });
    expect(confirm).toBeDisabled();

    await user.type(within(amountSheet).getByLabelText("Autre montant"), "7,5");
    await user.click(confirm);

    await waitFor(() => expect(amountSheet).not.toBeInTheDocument());
    await expectCartTotal("7,50 €");
  });

  it("ne propose que les produits du point de vente sélectionné", async () => {
    const { user } = await openCashRegister("Billetterie");

    expect(await screen.findByText("Billet samedi")).toBeInTheDocument();
    expect(screen.queryByText("Bière")).not.toBeInTheDocument();
    expect(screen.queryByText("Don libre")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Changer" }));
    const dialog = await screen.findByRole("dialog", {
      name: "Sélectionnez un point de vente",
    });
    await user.click(within(dialog).getByText("Bar"));

    expect(await screen.findByText("Bière")).toBeInTheDocument();
    expect(screen.getByText("Don libre")).toBeInTheDocument();
    expect(screen.queryByText("Billet samedi")).not.toBeInTheDocument();
  });

  describe("validation de la commande", () => {
    let sentOrders: ValidateOrderMutationVariables[];

    beforeEach(() => {
      sentOrders = [];
      mockGraphQLMutation(ValidateOrderDocument, (variables) => {
        sentOrders.push(variables);
        return { validateOrder: { id: 1 } };
      });
    });

    it("envoie la commande payée en espèces puis vide le panier", async () => {
      const { user } = await openCashRegister();
      const addBeer = await screen.findByRole("button", {
        name: "Ajouter Bière",
      });
      await user.click(addBeer);
      await user.click(addBeer);
      await user.click(screen.getByText("Don libre"));
      await user.click(await screen.findByRole("button", { name: /5,00\s€/ }));
      await expectCartTotal("11,00 €");

      await user.click(
        screen.getByRole("button", { name: "Passer au paiement" }),
      );
      const paymentDialog = await screen.findByRole("dialog", {
        name: "Choisir un moyen de paiement",
      });
      expect(sentOrders).toEqual([]);
      await user.click(
        within(paymentDialog).getByRole("button", { name: "Espece" }),
      );

      await screen.findByText("Commande validée avec succès");
      expect(sentOrders).toEqual([
        {
          editionId: 1,
          originId: 1,
          paymentMethod: ValidateOrderPaymentMethodInput.Cash,
          sales: [
            { budgetLineId: 10, quantity: 2 },
            { budgetLineId: 12, quantity: 1, unitPrice: 5 },
          ],
        },
      ]);
      await expectCartTotal("0,00 €");
    });

    it("envoie la commande payée par carte au retour de SumUp puis vide le panier", async () => {
      const { user, unmount } = await openCashRegister();
      const addBeer = await screen.findByRole("button", {
        name: "Ajouter Bière",
      });
      await user.click(addBeer);
      await user.click(addBeer);
      await expectCartTotal("6,00 €");

      await user.click(
        screen.getByRole("button", { name: "Passer au paiement" }),
      );
      const paymentDialog = await screen.findByRole("dialog", {
        name: "Choisir un moyen de paiement",
      });
      await user.click(
        within(paymentDialog).getByRole("button", { name: "Carte" }),
      );

      expect(openPaymentSwitchLink).toHaveBeenCalledWith(
        expect.objectContaining({ amount: 6 }),
      );
      expect(sentOrders).toEqual([]);

      // SumUp sends the volunteer back to the cash register once paid.
      unmount();
      window.history.replaceState(
        {},
        "",
        "/cash-register?smp-status=success&smp-tx-code=TX42",
      );
      renderCashRegister();

      await screen.findByText("Paiement carte confirme");
      expect(sentOrders).toEqual([
        {
          editionId: 1,
          originId: 1,
          paymentMethod: ValidateOrderPaymentMethodInput.Card,
          sales: [{ budgetLineId: 10, quantity: 2 }],
        },
      ]);
      await expectCartTotal("0,00 €");
    });

    it("conserve le panier et affiche l'erreur quand l'API refuse la commande", async () => {
      mockGraphQLMutationError(
        ValidateOrderDocument,
        "Ligne budget introuvable : 10",
      );
      const { user } = await openCashRegister();
      await user.click(
        await screen.findByRole("button", { name: "Ajouter Bière" }),
      );
      await expectCartTotal("3,00 €");

      await user.click(
        screen.getByRole("button", { name: "Passer au paiement" }),
      );
      await user.click(await screen.findByRole("button", { name: "Espece" }));

      expect(
        await screen.findByText("Erreur lors de la validation de la commande"),
      ).toBeInTheDocument();
      expect(
        screen.getByText("Ligne budget introuvable : 10"),
      ).toBeInTheDocument();
      await expectCartTotal("3,00 €");
    });
  });
});
