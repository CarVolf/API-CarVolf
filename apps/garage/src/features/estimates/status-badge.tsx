import { Badge } from "@/components/ui/badge";
import { type EstimateDisplayStatus } from "./schemas";
import { estimateStatus } from "@/config/status";

export function EstimateStatusBadge({ status }: { status: EstimateDisplayStatus }) {
  const tag = estimateStatus[status];
  return <Badge color={tag.color}>{tag.label}</Badge>;
}
