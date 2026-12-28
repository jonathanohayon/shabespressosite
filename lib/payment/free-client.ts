/** Browser side of an order that a promo code covers whole: no payment, one "confirm" button. */

import { checkoutAttemptId, forgetAttempt, readConfirmation, readRefusal, type Confirmation, type Refusal } from "./checkout-client";

const post = (path: string, body: object) =>
  fetch(`/api/checkout/free${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

/** May be repeated: the same attempt gives the same order. `confirmation`: what the success page asks with. */
export async function placeFreeOrder(request: object): Promise<{ confirmation: string } | { refusal: Refusal }> {
  try {
    const res = await post("", { ...request, attemptId: checkoutAttemptId() });
    const data = await res.json().catch(() => null);
    if (res.ok && data?.ok === true && typeof data.confirmation === "string") {
      forgetAttempt();
      return { confirmation: data.confirmation };
    }
    return { refusal: readRefusal(res.status, data) };
  } catch {
    return { refusal: { kind: "payment_unavailable" } };
  }
}

/** Creates nothing, so a reload shows the same confirmation. */
export async function confirmFree(confirmation: string): Promise<Confirmation> {
  try {
    const res = await post("/confirmation", { confirmation });
    const data = await res.json();
    return res.ok && data?.ok === true ? readConfirmation(data) : { screen: "not_confirmed" };
  } catch {
    return { screen: "not_confirmed" };
  }
}
