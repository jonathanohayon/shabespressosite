import { expect, it, vi } from "vitest";
import { query } from "@/lib/db";
import { createOrder, newOrderId } from "@/lib/orders/store";
import { products } from "@/lib/products";
import { confirm, create, customer, redirectFor, stubProviders, useFakeEnv } from "../unit/payment/helpers";

vi.mock("@/config/payment", async (load) => ({
  ...(await load<typeof import("@/config/payment")>()),
  ONLINE_PAYMENT_OPEN: false,
}));

it("gives no link, records no order and calls nobody while checkout is closed", async () => {
  useFakeEnv();
  const calls = stubProviders();
  const { status, body } = await create();
  expect([status, body]).toEqual([503, { error: "checkout_closed" }]);
  expect(calls).toEqual({ sign: [], verify: [], cancel: [], refund: [], invoice: [], hypInvoice: [], email: [] });
  expect(await query("SELECT id FROM orders")).toEqual([]);
});

it("still confirms the payment of a link given before it closed", async () => {
  useFakeEnv();
  stubProviders();
  const { price } = products[0];
  const id = await newOrderId();
  await createOrder(
    {
      id,
      locale: "fr",
      items: [{ product: products[0], quantity: 1 }],
      shipping: { method: "home", cost: 0 },
      subtotal: price,
      total: price,
      customer: { ...customer, country: "IL" },
    },
    null,
    { accepted: false, version: null },
  );
  const { body } = await confirm(redirectFor({ orderId: id, amount: price }));
  expect(body).toMatchObject({ ok: true, invoice: "sent", email: "sent" });
});
