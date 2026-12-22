import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import PaidTwice from "@/components/admin/PaidTwice";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {} }) }));

type Payments = Parameters<typeof PaidTwice>[0]["payments"];
const text = (payments: Payments, typed: string | null) =>
  renderToStaticMarkup(createElement(PaidTwice, { orderId: "SB1", payments, typed })).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

it("tells two card payments apart, without PayPal", () => {
  const shown = text([{ with: "hyp", transactionId: "1111" }, { with: "hyp", transactionId: "2222" }], "1111");
  expect(shown).not.toContain("PayPal");
  expect(shown).toContain("Numéro 1111");
  expect(shown).toContain("Numéro 2222");
  expect(shown).toContain("Le numéro 1111 est faux");
  expect(shown).not.toContain("Le numéro 2222 est faux");
});

it("offers a wrong number only for one the owner typed", () => {
  const payments: Payments = [{ with: "paypal", transactionId: "PP1" }, { with: "hyp", transactionId: "2222" }];
  expect(text(payments, null)).not.toContain("est faux");
  expect(text(payments, "2222")).toContain("Le numéro 2222 est faux");
});
