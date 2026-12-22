import type { PaidWith, RefundHow, RefundRefusal, RefundResult } from "@/lib/admin/types";

export const PROVIDER: Record<PaidWith, string> = { hyp: "Hyp", paypal: "PayPal" };

const refused = (place: string): Record<RefundRefusal, string> => ({
  amount_too_high: "le montant dépasse ce qui reste à rembourser",
  not_allowed: `${place} n’autorise pas ce remboursement`,
  other: `${place} n’a pas donné de raison claire`,
});

/** PayPal's own words for the refusals that call for something else than another try. */
const PAYPAL_REFUSED: Record<string, string> = {
  PAYPAL_UNAVAILABLE: "PayPal ne répond pas. Rien n’a été remboursé. Réessayez plus tard.",
  PARTIALLY_REFUNDED: "Une partie de ce paiement a déjà été remboursée dans PayPal. Terminez le remboursement là-bas.",
  TRANSACTION_DISPUTED: "Le client a ouvert un litige dans PayPal. Rien n’a été remboursé ici : répondez au litige dans PayPal.",
};

export function refundedText(how: RefundHow, paidWith: PaidWith): string {
  if (paidWith === "paypal") return "PayPal a remboursé le client.";
  return how === "cancelled"
    ? "Hyp a annulé le paiement avant son envoi à la banque : il ne sera pas débité."
    : "Hyp a accepté le remboursement : l’argent repart sur la carte du client.";
}

const checkIn = (place: string) =>
  `Le remboursement est peut-être passé. Vérifiez dans ${place} avant toute nouvelle tentative : le client pourrait être remboursé deux fois.`;

/** True whatever happened: no answer, or one the site does not understand. */
export const unknownRefund = (paidWith: PaidWith) =>
  `${PROVIDER[paidWith]} n’a pas confirmé clairement le remboursement. ${checkIn(PROVIDER[paidWith])}`;

/**
 * What the admin reads after a refund. Without a clear answer from our own
 * server, the money may have moved: never "nothing happened", never "try again".
 */
export function refundMessage(
  status: number,
  data: RefundResult | null,
  paidWith: PaidWith,
): { tone: "good" | "bad"; text: string } {
  const place = PROVIDER[paidWith];
  const bad = (text: string) => ({ tone: "bad" as const, text });
  if (!data || !("ok" in data)) {
    // These three come before anything is sent.
    if (status === 400 || status === 401 || status === 403) return bad("Demande refusée par le site. Rien n’a été remboursé.");
    return bad(`Pas de réponse claire. ${checkIn(place)}`);
  }
  if (data.ok) return { tone: "good", text: refundedText(data.how, paidWith) };
  switch (data.error) {
    case "refused": {
      const known = paidWith === "paypal" && PAYPAL_REFUSED[data.code];
      if (known) return bad(known);
      const why = refused(place)[data.reason] ?? refused(place).other;
      return bad(`Remboursement refusé : ${why}${data.code && ` (code ${place} ${data.code})`}. Rien n’a été remboursé.`);
    }
    case "already_refunded":
      return bad("Cette commande est déjà remboursée. Rien de plus n’a été envoyé.");
    case "in_progress":
      return bad("Un remboursement est déjà en cours pour cette commande. Rechargez la page dans quelques minutes.");
    case "amount_mismatch":
      return bad("Le montant affiché n’est plus le bon. Rien n’a été remboursé. Rechargez la page.");
    case "no_transaction":
      return bad(`Le site n’a pas le numéro de ce paiement. Rien n’a été remboursé : faites-le dans ${place}.`);
    case "paid_twice":
      return bad("Cette commande a été payée deux fois. Rien n’a été remboursé ici : suivez l’alerte en haut de la page.");
    case "not_paid":
    case "not_found":
      return bad("Cette commande ne peut pas être remboursée ici. Rien n’a été remboursé.");
    default:
      return bad(unknownRefund(paidWith));
  }
}
