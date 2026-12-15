import "server-only";
import { RWR_REASONS } from "../../config/checklists";
import { toCsv } from "../../lib/csv";
import { formatMobile } from "../../lib/validation";
import { formatDate, formatDateTime } from "@bms-carvolf/utils/format";
import type { RwrRow } from "./queries";
import { FOLLOW_UP_LABELS, RWR_STAGE_LABELS } from "./schemas";
import { rwrCaseStatus } from "../../config/status";

/** CSV of RWR cases. toCsv prefixes cells starting with = + - @ so spreadsheets don't run them. */
export function rwrCsv(rows: RwrRow[]): string {
  return toCsv(
    ["Job ID", "Raised", "Customer", "Mobile", "Vehicle", "Registration", "Reason", "Reason Note", "Stage", "Follow-up", "Follow-up Date", "Follow-up Notes", "Status", "Handed Back", "Returned As"],
    rows.map((r) => [
      r.jobNumber,
      formatDateTime(r.raisedAt),
      r.customer,
      formatMobile(r.phone),
      r.vehicle,
      r.registrationNo,
      RWR_REASONS[r.reason],
      r.reasonNote,
      RWR_STAGE_LABELS[r.stage],
      FOLLOW_UP_LABELS[r.followUpStatus],
      r.followUpAt ? formatDate(r.followUpAt) : "",
      r.followUpNotes,
      rwrCaseStatus[r.handedBackAt ? "handed_back" : "awaiting"].label,
      r.handedBackAt ? formatDateTime(r.handedBackAt) : "",
      r.returnedJobNumber,
    ]),
  );
}
