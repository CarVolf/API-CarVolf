import { Clock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { formatDate } from "@/lib/format";
import { approvalStatus } from "@/config/status";

/** "Pending Approval" tag plus the requested value, shown next to a field awaiting CarVolf. */
export function PendingChangeNote({ requested, since }: { requested: string; since: Date | string }) {
  return (
    <div className="flex flex-wrap items-center gap-2 txt-compact-xsmall text-ui-fg-subtle">
      <Badge color={approvalStatus.pending.color}>
        <Clock />
        Pending Approval
      </Badge>
      <span>
        Requested <span className="txt-compact-xsmall-plus text-ui-fg-base">{requested || "(remove)"}</span> on {formatDate(since)}
      </span>
    </div>
  );
}
