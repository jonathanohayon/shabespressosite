/** The tax invoice of a paid order, whoever issues it. */
import "server-only";

import { hypInvoiceExists } from "@/lib/hyp";
import type { SendOutcome } from "@/lib/orders/types";
import type { InvoiceIssuer, Order } from "@/lib/payment/order";
import { sendInvoice } from "@/lib/yeshinvoice";

/** What is kept with the order, to find the document again. */
export type InvoiceDocument = { by: InvoiceIssuer; number: string | null; url: string | null };

/**
 * Read once, when a card's payment page is asked for, and kept with the order: a switch
 * between the page and the payment would otherwise make two invoices, or none.
 */
export const hypIssuesInvoices = () => process.env.HYP_INVOICES === "on";

/** Hyp makes one with its own card payments only. PayPal's stay with Yeshinvoice. */
export const issuerOf = ({ invoiceBy, paidWith }: Pick<Order, "invoiceBy" | "paidWith">): InvoiceIssuer =>
  invoiceBy === "hyp" && paidWith === "hyp" ? "hyp" : "yeshinvoice";

const RECHECK_MS = 2_500;

/**
 * Hyp issued it with the payment: here it is only looked for, so asking again is harmless.
 * "failed" = Hyp shows no document; the owner is told, and nothing else is issued.
 */
async function fromHyp(transactionId: string | null | undefined): Promise<SendOutcome> {
  if (!transactionId) return "failed";
  if (await hypInvoiceExists(transactionId)) return "sent";
  await new Promise((resolve) => setTimeout(resolve, RECHECK_MS));
  return (await hypInvoiceExists(transactionId)) ? "sent" : "failed";
}

export async function issueInvoice(order: Order): Promise<{ outcome: SendOutcome; document: InvoiceDocument }> {
  const by = issuerOf(order);
  if (by === "hyp") return { outcome: await fromHyp(order.transactionId), document: { by, number: null, url: null } };
  let found: { number: string | null; url: string | null } = { number: null, url: null };
  const outcome = await sendInvoice(order, (document) => (found = document));
  return { outcome, document: { by, ...found } };
}
