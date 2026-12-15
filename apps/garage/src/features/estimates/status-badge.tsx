import { StatusBadge } from "@/components/carvolf/status-badge";
import { type EstimateDisplayStatus } from "@bms-carvolf/core/features/estimates/schemas";
import { estimateStatus } from "@bms-carvolf/core/config/status";

export function EstimateStatusBadge({ status }: { status: EstimateDisplayStatus }) {
  const tag = estimateStatus[status];
  return <StatusBadge tone={tag.color}>{tag.label}</StatusBadge>;
}
