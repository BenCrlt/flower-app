/**
 * Commandes HelloAsso enregistrées, telles que renvoyées dans `data[]` par
 * `GET /v5/organizations/{slug}/forms/Event/{formSlug}/orders`.
 *
 * Forme et valeurs vérifiées dans la spécification OpenAPI officielle de l'API
 * v5 (https://api.helloasso.com/v5/swagger/public/swagger.json, modèles
 * `Statistics.Order`, `Statistics.OrderItem`, `Statistics.OrderPayment`,
 * consultée le 2026-12-03). Données personnelles et identifiants factices.
 *
 * Ce qu'il faut savoir pour lire ces données :
 * - Tous les montants sont des entiers en centimes. `item.amount` est le prix
 *   payé pour l'article (après code promo, hors options) ; `item.initialAmount`
 *   le prix sans réduction.
 * - Une commande n'a pas d'état. L'état se lit sur les articles et les
 *   paiements :
 *   - `ItemState` (`items[].state`) : `Waiting`, `Processed` (payé et valide),
 *     `Registered` (enregistré à la main par l'association, valide), `Deleted`,
 *     `Unknown`, `Canceled` (annulé, plus valide), `Refused`, `Abandoned`.
 *     Il n'existe PAS d'état d'article `Refunded`.
 *   - `PaymentState` (`payments[].state`) : `Authorized` (payé), `Refunded`
 *     (remboursé), `Refunding` (remboursement en cours), `Canceled`,
 *     `Contested`, `Refused`, `Pending`, `Registered`… (énumération complète
 *     dans la spécification).
 *   - `OperationState` (`payments[].refundOperations[].status`) : `Unknown`,
 *     `Init`, `Processing`, `Processed`, `Error`, `InternalError`, `Refused`,
 *     `Aborted`, `Canceled`.
 * - `items[].tierId` est l'identifiant du tarif, rattaché à une ligne
 *   budgétaire par `budget_lines.helloAssoProductId`. `items[].id` devient
 *   `sales.helloAssoSaleItemId` et `id` devient `orders.helloAssoOrderId`.
 *
 * NON VÉRIFIÉ sur une vraie réponse : l'état des articles d'une commande
 * remboursée (restent-ils `Processed` ?) et la forme exacte d'un remboursement
 * partiel. Les fixtures ci-dessous suivent l'hypothèse la plus probable d'après
 * la spécification ; à confirmer sur le bac à sable
 * (https://api.helloasso-sandbox.com/v5) avant de s'y fier pour #78.
 */

const ORGANIZATION = {
  organizationName: "Flower Music Festival",
  organizationSlug: "test-organization",
  organizationType: "Association1901",
  organizationIsUnderColucheLaw: false,
};

export const FORM_SLUG = "flower-music-festival-2026";

/** Tarifs du formulaire (`tiers[].id` de `/forms/Event/{slug}/public`). */
export const TIER_PASS_SAMEDI = 13800101;
export const TIER_PASS_WEEKEND = 13800102;
/** Tarif qui n'est rattaché à aucune ligne budgétaire dans les tests. */
export const TIER_PARKING = 13800103;

export type HelloAssoOrderFixture = typeof paidOrder;

type ItemInput = {
  id: number;
  tierId: number;
  name: string;
  amount: number;
  /** Prix du tarif avant réduction ; par défaut égal à `amount`. */
  initialAmount?: number;
  discount?: { code: string; amount: number };
  state?: string;
  paymentId: number;
};

function item({
  id,
  tierId,
  name,
  amount,
  initialAmount,
  discount,
  state,
  paymentId,
}: ItemInput) {
  return {
    payments: [{ id: paymentId, shareAmount: amount }],
    name,
    user: { firstName: "Camille", lastName: "Martin" },
    priceCategory: "Fixed",
    ticketUrl: `https://www.helloasso.com/associations/test-organization/evenements/${FORM_SLUG}/ticket/${id}`,
    qrCode: `qr-${id}`,
    tierDescription: name,
    tierId,
    id,
    amount,
    type: "Registration",
    initialAmount: initialAmount ?? amount,
    ...(discount ? { discount } : {}),
    state: state ?? "Processed",
  };
}

type OrderInput = {
  id: number;
  date: string;
  items: ReturnType<typeof item>[];
  paymentId: number;
  paymentState?: string;
  refundOperations?: {
    id: number;
    amount: number;
    amountTip: number;
    status: string;
    meta: { createdAt: string; updatedAt: string };
  }[];
};

function order({
  id,
  date,
  items,
  paymentId,
  paymentState,
  refundOperations,
}: OrderInput) {
  const total = items.reduce((sum, { amount }) => sum + amount, 0);
  const discount = items.reduce(
    (sum, { amount, initialAmount }) => sum + initialAmount - amount,
    0,
  );
  return {
    payer: {
      email: "camille.martin@example.org",
      country: "FRA",
      firstName: "Camille",
      lastName: "Martin",
    },
    items,
    payments: [
      {
        items: items.map(({ id: itemId, amount }) => ({
          id: itemId,
          shareAmount: amount,
          shareItemAmount: amount,
        })),
        cashOutState: "MoneyIn",
        paymentReceiptUrl: `https://www.helloasso.com/associations/test-organization/paiement-attestation/${paymentId}`,
        id: paymentId,
        amount: total,
        amountTip: 0,
        date,
        paymentMeans: "Card",
        installmentNumber: 1,
        state: paymentState ?? "Authorized",
        type: "Offline",
        meta: { createdAt: date, updatedAt: date },
        refundOperations: refundOperations ?? [],
      },
    ],
    amount: { total, vat: 0, discount },
    id,
    date,
    formSlug: FORM_SLUG,
    formType: "Event",
    ...ORGANIZATION,
    checkoutIntentId: id + 500000,
    meta: { createdAt: date, updatedAt: date },
    isAnonymous: false,
    isAmountHidden: false,
  };
}

/** Commande payée : un pass samedi et un pass week-end. */
export const paidOrder = order({
  id: 120000001,
  date: "2026-05-02T10:15:42.513+02:00",
  paymentId: 130000001,
  items: [
    item({
      id: 140000001,
      tierId: TIER_PASS_SAMEDI,
      name: "Pass samedi",
      amount: 2500,
      paymentId: 130000001,
    }),
    item({
      id: 140000002,
      tierId: TIER_PASS_WEEKEND,
      name: "Pass week-end",
      amount: 4000,
      paymentId: 130000001,
    }),
  ],
});

/** Commande payée plus tard dans le mois : un pass week-end. */
export const secondPaidOrder = order({
  id: 120000002,
  date: "2026-05-14T18:02:07.081+02:00",
  paymentId: 130000002,
  items: [
    item({
      id: 140000003,
      tierId: TIER_PASS_WEEKEND,
      name: "Pass week-end",
      amount: 4000,
      paymentId: 130000002,
    }),
  ],
});

/** Commande payée fin mai : un pass samedi. */
export const thirdPaidOrder = order({
  id: 120000003,
  date: "2026-05-27T21:44:59.900+02:00",
  paymentId: 130000003,
  items: [
    item({
      id: 140000004,
      tierId: TIER_PASS_SAMEDI,
      name: "Pass samedi",
      amount: 2500,
      paymentId: 130000003,
    }),
  ],
});

/**
 * Commande payée dont un article (parking) a un tarif rattaché à aucune ligne
 * budgétaire.
 */
export const orderWithUnmappedItem = order({
  id: 120000004,
  date: "2026-05-20T09:30:00.000+02:00",
  paymentId: 130000004,
  items: [
    item({
      id: 140000005,
      tierId: TIER_PASS_SAMEDI,
      name: "Pass samedi",
      amount: 2500,
      paymentId: 130000004,
    }),
    item({
      id: 140000006,
      tierId: TIER_PARKING,
      name: "Parking",
      amount: 500,
      paymentId: 130000004,
    }),
  ],
});

/**
 * Commande payée avec un code promo : le pass samedi (tarif 25,00 €) a été payé
 * 19,99 €. `amount` est le prix payé après réduction, `initialAmount` le prix
 * du tarif.
 */
export const discountedOrder = order({
  id: 120000007,
  date: "2026-05-10T16:45:00.000+02:00",
  paymentId: 130000007,
  items: [
    item({
      id: 140000011,
      tierId: TIER_PASS_SAMEDI,
      name: "Pass samedi",
      amount: 1999,
      initialAmount: 2500,
      discount: { code: "BENEVOLE", amount: 501 },
      paymentId: 130000007,
    }),
  ],
});

/** Commande payée dont l'unique article (parking) n'est rattaché à rien. */
export const unmappedOnlyOrder = order({
  id: 120000008,
  date: "2026-05-11T08:00:00.000+02:00",
  paymentId: 130000008,
  items: [
    item({
      id: 140000012,
      tierId: TIER_PARKING,
      name: "Parking",
      amount: 500,
      paymentId: 130000008,
    }),
  ],
});

/**
 * Commande entièrement remboursée (#78) : paiement `Refunded`, une opération
 * de remboursement `Processed` du montant total. Les articles restent
 * `Processed` (NON VÉRIFIÉ, voir en tête de fichier).
 */
export const refundedOrder = order({
  id: 120000005,
  date: "2026-05-05T12:00:00.000+02:00",
  paymentId: 130000005,
  paymentState: "Refunded",
  refundOperations: [
    {
      id: 150000001,
      amount: 6500,
      amountTip: 0,
      status: "Processed",
      meta: {
        createdAt: "2026-05-08T09:00:00.000+02:00",
        updatedAt: "2026-05-08T09:00:00.000+02:00",
      },
    },
  ],
  items: [
    item({
      id: 140000007,
      tierId: TIER_PASS_SAMEDI,
      name: "Pass samedi",
      amount: 2500,
      paymentId: 130000005,
    }),
    item({
      id: 140000008,
      tierId: TIER_PASS_WEEKEND,
      name: "Pass week-end",
      amount: 4000,
      paymentId: 130000005,
    }),
  ],
});

/**
 * Commande partiellement remboursée (#78) : le paiement reste `Authorized`,
 * une opération de remboursement `Processed` couvre le pass samedi, dont
 * l'article passe `Canceled` (NON VÉRIFIÉ, voir en tête de fichier).
 */
export const partiallyRefundedOrder = order({
  id: 120000006,
  date: "2026-05-06T15:20:00.000+02:00",
  paymentId: 130000006,
  refundOperations: [
    {
      id: 150000002,
      amount: 2500,
      amountTip: 0,
      status: "Processed",
      meta: {
        createdAt: "2026-05-09T11:00:00.000+02:00",
        updatedAt: "2026-05-09T11:00:00.000+02:00",
      },
    },
  ],
  items: [
    item({
      id: 140000009,
      tierId: TIER_PASS_SAMEDI,
      name: "Pass samedi",
      amount: 2500,
      state: "Canceled",
      paymentId: 130000006,
    }),
    item({
      id: 140000010,
      tierId: TIER_PASS_WEEKEND,
      name: "Pass week-end",
      amount: 4000,
      paymentId: 130000006,
    }),
  ],
});

/**
 * `count` commandes payées distinctes (un pass samedi chacune), construites
 * sur le modèle de `paidOrder`, pour remplir plusieurs pages de résultats.
 */
export function manyPaidOrders(count: number): HelloAssoOrderFixture[] {
  return Array.from({ length: count }, (_, index) => {
    const day = String((index % 28) + 1).padStart(2, "0");
    return order({
      id: 121000000 + index,
      date: `2026-04-${day}T12:00:00.000+02:00`,
      paymentId: 131000000 + index,
      items: [
        item({
          id: 141000000 + index,
          tierId: TIER_PASS_SAMEDI,
          name: "Pass samedi",
          amount: 2500,
          paymentId: 131000000 + index,
        }),
      ],
    });
  });
}
