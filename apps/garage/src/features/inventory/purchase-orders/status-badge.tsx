import { Badge } from "@/components/ui/badge";
import { type PoStatus } from "./schemas";
import { purchaseOrderStatus } from "@/config/status";

export function PoStatusBadge({ status }: { status: PoStatus }) {
  const tag = purchaseOrderStatus[status];
  return <Badge color={tag.color}>{tag.label}</Badge>;
}
