import { StatusBadge } from "@/components/carvolf/status-badge";
import { type PoStatus } from "@bms-carvolf/core/features/inventory/purchase-orders/schemas";
import { purchaseOrderStatus } from "@bms-carvolf/core/config/status";

export function PoStatusBadge({ status }: { status: PoStatus }) {
  const tag = purchaseOrderStatus[status];
  return <StatusBadge tone={tag.color}>{tag.label}</StatusBadge>;
}
