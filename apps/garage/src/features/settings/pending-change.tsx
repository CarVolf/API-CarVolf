import { Clock } from "lucide-react";
import { StatusBadge } from "@/components/carvolf/status-badge";
import { formatDate } from "@bms-carvolf/utils/format";
import { approvalStatus } from "@bms-carvolf/core/config/status";

/** "Pending Approval" tag plus the requested value, shown next to a field awaiting CarVolf. */
export function PendingChangeNote({ requested, since }: { requested: string; since: Date | string }) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
      <StatusBadge tone={approvalStatus.pending.color}>
        <Clock />
        Pending Approval
      </StatusBadge>
      <span>
        Requested <span className="text-xs font-medium text-foreground">{requested || "(remove)"}</span> on {formatDate(since)}
      </span>
    </div>
  );
}
