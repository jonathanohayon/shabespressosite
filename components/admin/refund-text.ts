import type { RefundHow, RefundRefusal, RefundResult } from "@/lib/admin/types";

const REFUSED: Record<RefundRefusal, string> = {
  amount_too_high: "le montant dépasse ce qui reste à rembourser",
  not_allowed: "Hyp n’autorise pas ce remboursement",
  other: "Hyp n’a pas donné de raison claire",
};

export const REFUNDED: Record<RefundHow, string> = {
  cancelled: "Hyp a annulé le paiement avant son envoi à la banque : il ne sera pas débité.",
  refunded: "Hyp a accepté le remboursement : l’argent repart sur la carte du client.",
};

export const CHECK_IN_HYP =
  "Le remboursement est peut-être passé. Vérifiez dans Hyp avant toute nouvelle tentative : le client pourrait être remboursé deux fois.";

/** True whatever happened: no answer, or one the site does not understand. */
export const UNKNOWN_REFUND = `Hyp n’a pas confirmé clairement le remboursement. ${CHECK_IN_HYP}`;

/**
 * What the admin reads after a refund. Without a clear answer from our own
 * server, the money may have moved: never "nothing happened", never "try again".
 */
export function refundMessage(status: number, data: RefundResult | null): { tone: "good" | "bad"; text: string } {
  const bad = (text: string) => ({ tone: "bad" as const, text });
  if (!data || !("ok" in data)) {
    // These three come before anything is sent to Hyp.
    if (status === 400 || status === 401 || status === 403) return bad("Demande refusée par le site. Rien n’a été remboursé.");
    return bad(`Pas de réponse claire. ${CHECK_IN_HYP}`);
  }
  if (data.ok) return { tone: "good", text: REFUNDED[data.how] };
  switch (data.error) {
    case "refused":
      return bad(`Remboursement refusé : ${REFUSED[data.reason] ?? REFUSED.other}${data.code && ` (code Hyp ${data.code})`}. Rien n’a été remboursé.`);
    case "already_refunded":
      return bad("Cette commande est déjà remboursée. Rien de plus n’a été envoyé.");
    case "in_progress":
      return bad("Un remboursement est déjà en cours pour cette commande. Rechargez la page dans quelques minutes.");
    case "amount_mismatch":
      return bad("Le montant affiché n’est plus le bon. Rien n’a été remboursé. Rechargez la page.");
    case "no_transaction":
      return bad("Le site n’a pas le numéro de transaction de cette commande. Rien n’a été remboursé : faites-le dans Hyp.");
    case "refund_in_paypal":
      return bad("Cette commande a été payée avec PayPal. Rien n’a été remboursé ici : faites-le dans PayPal.");
    case "paid_twice":
      return bad("Cette commande a été payée deux fois. Rien n’a été remboursé ici : remboursez un seul des deux paiements, dans PayPal ou dans Hyp.");
    case "not_paid":
    case "not_found":
      return bad("Cette commande ne peut pas être remboursée ici. Rien n’a été remboursé.");
    default:
      return bad(UNKNOWN_REFUND);
  }
}
