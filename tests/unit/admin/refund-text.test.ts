import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import RefundOutcome from "@/components/admin/RefundOutcome";
import { refundMessage, unknownRefund } from "@/components/admin/refund-text";

const refused = (code: string) => ({ ok: false, error: "refused", reason: "other", code }) as const;

it("names the place that took the money", () => {
  for (const [paidWith, place, other] of [["hyp", "Hyp", "PayPal"], ["paypal", "PayPal", "Hyp"]] as const) {
    const texts = [
      unknownRefund(paidWith),
      refundMessage(200, { ok: true, refundedAt: "", how: "refunded" }, paidWith).text,
      refundMessage(200, refused("X1"), paidWith).text,
      refundMessage(200, { ok: false, error: "no_transaction" }, paidWith).text,
      refundMessage(500, null, paidWith).text,
    ];
    for (const text of texts) {
      expect(text).toContain(place);
      expect(text).not.toContain(other);
    }
  }
});

it("says what to do about PayPal's refusals, and quotes the others", () => {
  expect(refundMessage(409, refused("PAYPAL_UNAVAILABLE"), "paypal").text).toContain("Réessayez plus tard");
  expect(refundMessage(409, refused("PARTIALLY_REFUNDED"), "paypal").text).toContain("Terminez le remboursement là-bas");
  expect(refundMessage(409, refused("PENDING"), "paypal").text).toContain("code PayPal PENDING");
});

it("never says that nothing was refunded when it is not certain", () => {
  for (const paidWith of ["hyp", "paypal"] as const) {
    for (const [status, data] of [[500, null], [0, null], [409, { ok: false, error: "unknown" }]] as const) {
      const { tone, text } = refundMessage(status, data, paidWith);
      expect(tone).toBe("bad");
      expect(text).toContain("peut-être passé");
      expect(text).not.toContain("Rien n’a été remboursé");
    }
  }
});

it("asks what the owner saw, in the place that took the money", () => {
  const form = (paidWith: "hyp" | "paypal") =>
    renderToStaticMarkup(
      createElement(RefundOutcome, { orderId: "SB1", amount: "295 ₪", transactionId: "T1", paidWith, onDone: () => {}, onStale: () => {} }),
    );
  expect(form("paypal")).toContain("dans PayPal ?");
  expect(form("paypal")).not.toMatch(/Hyp|998|annulé/);
  expect(form("hyp")).toContain("998");
  expect(form("hyp")).not.toContain("PayPal");
});
