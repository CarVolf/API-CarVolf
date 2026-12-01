import { StatusBadge } from "@/components/carvolf/status-badge";
import { type PoStatus } from "./schemas";
import { purchaseOrderStatus } from "@/config/status";

export function PoStatusBadge({ status }: { status: PoStatus }) {
  const tag = purchaseOrderStatus[status];
  return <StatusBadge tone={tag.color}>{tag.label}</StatusBadge>;
}
