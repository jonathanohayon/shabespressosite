import type { DeliveryStatus, OrderStatus, RefundStatus } from "@/lib/admin/types";
import Badge from "./Badge";
import { deliveryLabel, needsAttention, ORDER_STATUS } from "./labels";

export const OrderBadge = ({ status }: { status: OrderStatus }) => (
  <Badge tone={status === "paid" ? "good" : "quiet"}>{ORDER_STATUS[status]}</Badge>
);

/** Shown next to "payée": the payment did happen. */
export const CancelledBadge = ({ cancelledAt }: { cancelledAt: string | null }) =>
  cancelledAt ? <Badge tone="bad">Annulée</Badge> : null;

export const RefundBadge = ({ refund }: { refund: RefundStatus }) =>
  refund === "refunded" ? (
    <Badge tone="quiet">Remboursée</Badge>
  ) : refund === "unknown" ? (
    <Badge tone="bad">Remboursement à vérifier</Badge>
  ) : null;

export const DeliveryBadge = ({ what, status }: { what: "invoice" | "email"; status: DeliveryStatus }) => (
  <Badge tone={needsAttention(status) ? "bad" : status === "sent" ? "good" : "quiet"}>{deliveryLabel(what, status)}</Badge>
);
