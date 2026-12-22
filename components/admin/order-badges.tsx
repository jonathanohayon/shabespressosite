import type { DeliveryStatus, OrderStatus } from "@/lib/admin/types";
import Badge from "./Badge";
import { deliveryLabel, needsAttention, ORDER_STATUS } from "./labels";

export const OrderBadge = ({ status }: { status: OrderStatus }) => (
  <Badge tone={status === "paid" ? "good" : "quiet"}>{ORDER_STATUS[status]}</Badge>
);

export const DeliveryBadge = ({ what, status }: { what: "invoice" | "email"; status: DeliveryStatus }) => (
  <Badge tone={needsAttention(status) ? "bad" : status === "sent" ? "good" : "quiet"}>{deliveryLabel(what, status)}</Badge>
);
