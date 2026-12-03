import { SalesPanel } from "@/features/sales/components/sales-panel";
import {
  CancelOrderDocument,
  CancelOrderMutationVariables,
  CancelSaleDocument,
  CancelSaleMutationVariables,
  GetEditionsDocument,
  GetOrderOriginsDocument,
  GetOrdersDocument,
  GetOrdersQuery,
} from "@/generated/graphql";
import { screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { anEdition, anOrder, anOrderSale } from "../utils/factories";
import { mockGraphQLMutation, mockGraphQLQuery } from "../utils/msw";
import { renderScreen } from "../utils/render";

// The signed-in user. Better Auth keeps the session in a global store loaded
// asynchronously: the test sets the user's role directly instead.
const session = vi.hoisted(() => ({ role: "user" as "user" | "admin" }));
vi.mock("@/lib/auth-client", () => ({
  authClient: {
    useSession: () => ({
      data: { user: { id: "user-1", username: "alice", role: session.role } },
      isPending: false,
    }),
  },
}));

const biere = anOrderSale({ id: 1, quantity: 2, unitPrice: "3.00" });
const soft = anOrderSale({
  id: 2,
  budgetLineId: 11,
  unitPrice: "2.50",
  budgetLine: {
    id: 11,
    name: "Soft",
    estimatedUnitPrice: "2.50",
    category: { id: 1, name: "Boissons", color: "#2563eb" },
  },
});
const cashOrder = anOrder({ id: 7, totalAmount: 8.5, sales: [biere, soft] });

function renderSalesPage({
  role,
  orders,
  editionActive = true,
}: {
  role: "user" | "admin";
  orders: GetOrdersQuery["orders"];
  editionActive?: boolean;
}) {
  session.role = role;
  mockGraphQLQuery(GetEditionsDocument, {
    editions: [anEdition({ active: editionActive })],
  });
  mockGraphQLQuery(GetOrderOriginsDocument, {
    orderOrigins: [{ id: 1, name: "Bar", isPhysical: true }],
  });
  mockGraphQLQuery(GetOrdersDocument, { orders });
  return renderScreen(<SalesPanel />);
}

/** Opens the order's details (its sales) by clicking its row. */
async function openOrder(
  user: ReturnType<typeof renderSalesPage>["user"],
  authorUsername: string,
) {
  await user.click(await screen.findByText(authorUsername));
  return screen.findByText(/Détails de la commande/);
}

describe("Annulation depuis la page Ventes", () => {
  it("un administrateur annule une vente de caisse après confirmation", async () => {
    let sent: CancelSaleMutationVariables | undefined;
    mockGraphQLMutation(CancelSaleDocument, (variables) => {
      sent = variables;
      return { cancelSale: { id: variables.saleId, cancelledAt: "1" } };
    });
    const { user } = renderSalesPage({ role: "admin", orders: [cashOrder] });

    await openOrder(user, "benevole");
    await user.click(
      await screen.findByRole("button", { name: "Annuler la vente Bière" }),
    );
    const dialog = await screen.findByRole("dialog");
    await user.click(
      within(dialog).getByRole("button", { name: "Confirmer l'annulation" }),
    );

    await expect.poll(() => sent).toEqual({ saleId: 1 });
    expect(await screen.findByText("Vente annulée")).toBeInTheDocument();
  });

  it("un administrateur annule une commande de caisse entière après confirmation", async () => {
    let sent: CancelOrderMutationVariables | undefined;
    mockGraphQLMutation(CancelOrderDocument, (variables) => {
      sent = variables;
      return { cancelOrder: { id: variables.orderId } };
    });
    const { user } = renderSalesPage({ role: "admin", orders: [cashOrder] });

    await user.click(
      await screen.findByRole("button", { name: "Annuler la commande" }),
    );
    const dialog = await screen.findByRole("dialog");
    await user.click(
      within(dialog).getByRole("button", { name: "Confirmer l'annulation" }),
    );

    await expect.poll(() => sent).toEqual({ orderId: 7 });
    expect(await screen.findByText("Commande annulée")).toBeInTheDocument();
  });

  it("n'affiche aucune action d'annulation à un utilisateur qui n'est pas administrateur", async () => {
    const { user } = renderSalesPage({ role: "user", orders: [cashOrder] });

    await openOrder(user, "benevole");

    expect(
      screen.queryByRole("button", { name: /Annuler la/ }),
    ).not.toBeInTheDocument();
  });

  it("n'affiche aucune action d'annulation sur une vente HelloAsso", async () => {
    const helloAssoOrder = anOrder({
      id: 8,
      helloAssoOrderId: 1001,
      author: null,
      authorId: null,
      payerFirstName: "Jeanne",
      payerLastName: "Dupont",
      origin: { id: 2, name: "HelloAsso" },
      sales: [anOrderSale({ id: 3, unitPrice: "25.00" })],
    });
    const { user } = renderSalesPage({
      role: "admin",
      orders: [helloAssoOrder],
    });

    await openOrder(user, "Jeanne Dupont");

    expect(
      screen.queryByRole("button", { name: /Annuler la/ }),
    ).not.toBeInTheDocument();
  });

  it("n'affiche aucune action d'annulation sur une édition clôturée", async () => {
    const { user } = renderSalesPage({
      role: "admin",
      orders: [cashOrder],
      editionActive: false,
    });

    await openOrder(user, "benevole");

    expect(
      screen.queryByRole("button", { name: /Annuler la/ }),
    ).not.toBeInTheDocument();
  });

  it("signale une vente annulée, avec son auteur, et ne propose plus de l'annuler", async () => {
    const cancelledBiere = {
      ...biere,
      cancelledAt: String(Date.parse("2026-06-13T22:15:00+02:00")),
      cancelledBy: { id: "user-1", username: "alice" },
    };
    const { user } = renderSalesPage({
      role: "admin",
      orders: [
        { ...cashOrder, totalAmount: 2.5, sales: [cancelledBiere, soft] },
      ],
    });

    const details = await openOrder(user, "benevole");
    const table = details.closest("[data-slot=card]") as HTMLElement;

    const biereRow = within(table).getByText("Bière").closest("tr")!;
    expect(within(biereRow).getByText("Annulée")).toBeInTheDocument();
    expect(within(biereRow).getByText(/par alice/)).toBeInTheDocument();
    expect(
      within(table).queryByRole("button", { name: "Annuler la vente Bière" }),
    ).not.toBeInTheDocument();
    expect(
      within(table).getByRole("button", { name: "Annuler la vente Soft" }),
    ).toBeInTheDocument();
  });

  it("signale une commande dont toutes les ventes sont annulées", async () => {
    const cancelled = {
      cancelledAt: String(Date.parse("2026-06-13T22:15:00+02:00")),
      cancelledBy: { id: "user-1", username: "alice" },
    };
    renderSalesPage({
      role: "admin",
      orders: [
        {
          ...cashOrder,
          totalAmount: 0,
          sales: [
            { ...biere, ...cancelled },
            { ...soft, ...cancelled },
          ],
        },
      ],
    });

    const authorCell = await screen.findByText("benevole");
    const orderRow = authorCell.closest("tr")!;
    expect(within(orderRow).getByText("Annulée")).toBeInTheDocument();
    expect(
      within(orderRow).queryByRole("button", { name: "Annuler la commande" }),
    ).not.toBeInTheDocument();
  });
});
