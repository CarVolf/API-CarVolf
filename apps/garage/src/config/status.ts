/**
 * One mapping from domain status → tag colour, used by every list and detail screen.
 * Statuses come from the product document (job sheet lifecycle, estimates, invoices, stock).
 * Colour meanings: green done/healthy · blue active · purple waiting on a check ·
 * orange needs attention · red blocked/lost/overdue · neutral inactive or not started.
 */
export type TagColor = "neutral" | "green" | "orange" | "red" | "blue" | "purple";

/** The visit (job.stage): one Job ID from arrival to exit. */
export const jobStage = {
  checked_in: { label: "Checked In", color: "blue" },
  inspection: { label: "Inspection", color: "blue" },
  estimate: { label: "Estimate", color: "orange" },
  in_service: { label: "In Service", color: "blue" },
  quality_check: { label: "Quality Check", color: "purple" },
  ready_for_delivery: { label: "Ready for Delivery", color: "green" },
  delivered: { label: "Delivered", color: "neutral" },
  rwr: { label: "RWR", color: "red" },
  cancelled: { label: "Cancelled", color: "neutral" },
} as const satisfies Record<string, { label: string; color: TagColor }>;

/** Job sheet lifecycle (work_order.status). */
export const workOrderStatus = {
  received: { label: "Received", color: "neutral" },
  in_progress: { label: "In Progress", color: "blue" },
  awaiting_parts: { label: "Awaiting Parts", color: "orange" },
  paused: { label: "Paused", color: "neutral" },
  awaiting_qc: { label: "Awaiting QC", color: "purple" },
  completed: { label: "Completed", color: "green" },
  delivered: { label: "Delivered", color: "neutral" },
  rwr: { label: "RWR", color: "red" },
  cancelled: { label: "Cancelled", color: "neutral" },
} as const satisfies Record<string, { label: string; color: TagColor }>;

export const inspectionStatus = {
  draft: { label: "In Progress", color: "blue" },
  completed: { label: "Completed", color: "green" },
} as const satisfies Record<string, { label: string; color: TagColor }>;

export const inspectionResult = {
  ok: { label: "OK", color: "green" },
  attention: { label: "Attention", color: "orange" },
  issue: { label: "Issue", color: "red" },
} as const satisfies Record<string, { label: string; color: TagColor }>;

export const partAvailability = {
  available: { label: "Available", color: "green" },
  reserved: { label: "Reserved", color: "blue" },
  issued: { label: "Issued", color: "green" },
  pending: { label: "Pending", color: "orange" },
} as const satisfies Record<string, { label: string; color: TagColor }>;

export const qcResult = {
  pass: { label: "Passed", color: "green" },
  fail: { label: "Failed", color: "red" },
} as const satisfies Record<string, { label: string; color: TagColor }>;

export const priorityTag = {
  low: { label: "Low", color: "neutral" },
  medium: { label: "Medium", color: "orange" },
  high: { label: "High", color: "red" },
} as const satisfies Record<string, { label: string; color: TagColor }>;

export const estimateStatus = {
  draft: { label: "Draft", color: "neutral" },
  sent: { label: "Awaiting Approval", color: "blue" },
  approved: { label: "Approved", color: "green" },
  rejected: { label: "Rejected", color: "red" },
  /** Derived, not stored: sent and past valid_until. */
  expired: { label: "Expired", color: "orange" },
} as const satisfies Record<string, { label: string; color: TagColor }>;

export const invoiceStatus = {
  paid: { label: "Paid", color: "green" },
  partial: { label: "Partial", color: "orange" },
  unpaid: { label: "Unpaid", color: "neutral" },
  overdue: { label: "Overdue", color: "red" },
} as const satisfies Record<string, { label: string; color: TagColor }>;

export const stockStatus = {
  in_stock: { label: "In Stock", color: "green" },
  low_stock: { label: "Low Stock", color: "orange" },
  out_of_stock: { label: "Out of Stock", color: "red" },
} as const satisfies Record<string, { label: string; color: TagColor }>;

export const purchaseOrderStatus = {
  draft: { label: "Draft", color: "neutral" },
  pending: { label: "Pending", color: "blue" },
  partially_received: { label: "Partially Received", color: "orange" },
  received: { label: "Received", color: "green" },
  cancelled: { label: "Cancelled", color: "neutral" },
} as const satisfies Record<string, { label: string; color: TagColor }>;

type TagMap = Record<string, { label: string; color: TagColor }>;

/** Plain labels from a tag map, for filters, selects and CSV columns. */
export function tagLabels<T extends TagMap>(tags: T): { [K in keyof T]: T[K]["label"] } {
  return Object.fromEntries(Object.entries(tags).map(([k, v]) => [k, v.label])) as { [K in keyof T]: T[K]["label"] };
}

/** Markers (Primary, Default, OEM, You, System) name a fact, not a state: neutral. */
export const markerColor: TagColor = "neutral";

/** Any on/off record: suppliers, bays, add-ons, branch rows, vehicles on a customer. */
export const activeState = {
  active: { label: "Active", color: "green" },
  inactive: { label: "Inactive", color: "neutral" },
} as const satisfies TagMap;

/** Shown to customers or kept off the menu (plans, garage services). */
export const visibilityState = {
  public: { label: "Public", color: "green" },
  hidden: { label: "Hidden", color: "neutral" },
} as const satisfies TagMap;

/** A feature switch as it applies to one garage. */
export const switchState = {
  on: { label: "On", color: "green" },
  off: { label: "Off", color: "neutral" },
} as const satisfies TagMap;

/** Invoice tags: payment states plus Draft, Void and Pay Later (balance kept in Outstanding). */
export const invoiceTag = {
  ...invoiceStatus,
  draft: { label: "Draft", color: "neutral" },
  void: { label: "Void", color: "neutral" },
  pay_later: { label: "Pay Later", color: "blue" },
} as const satisfies TagMap;

/** The bill on a vehicle waiting for delivery. */
export const billState = {
  paid: invoiceStatus.paid,
  partial: invoiceStatus.partial,
  unpaid: invoiceStatus.unpaid,
  pay_later: invoiceTag.pay_later,
  not_issued: { label: "Not Issued", color: "neutral" },
} as const satisfies TagMap;

/** delivery.status */
export const deliveryStatus = {
  ready: { label: "Ready for Delivery", color: "green" },
  gate_pass_issued: { label: "Gate Pass Issued", color: "blue" },
  delivered: { label: "Delivered", color: "neutral" },
} as const satisfies TagMap;

/** An RWR case: the vehicle is still here, or has been handed back. */
export const rwrCaseStatus = {
  awaiting: { label: "Awaiting Handover", color: "orange" },
  handed_back: { label: "Handed Back", color: "green" },
} as const satisfies TagMap;

/** Vehicle on the vehicles list (derived from its jobs and archive flag). */
export const vehicleStatus = {
  in_workshop: { label: "In Workshop", color: "blue" },
  active: { label: "Active", color: "green" },
  inactive: { label: "Inactive", color: "neutral" },
} as const satisfies TagMap;

/** Document reminders (insurance, PUC, warranty, next service). */
export const reminderStatus = {
  not_set: { label: "Not Set", color: "neutral" },
  expired: { label: "Expired", color: "red" },
  due: { label: "Due", color: "orange" },
  ok: { label: "OK", color: "green" },
} as const satisfies TagMap;

/** Staff members, branches and console admins (record_status). */
export const recordStatus = {
  active: { label: "Active", color: "green" },
  invited: { label: "Invited", color: "orange" },
  disabled: { label: "Disabled", color: "neutral" },
} as const satisfies TagMap;

/** Whether a staff member can sign in. */
export const loginState = {
  active: { label: "Can Sign In", color: "green" },
  pending: { label: "Invite Pending", color: "orange" },
  none: { label: "No Login", color: "neutral" },
} as const satisfies TagMap;

/** Role kind on the roles list. Both are markers. */
export const roleType = {
  system: { label: "System", color: "neutral" },
  custom: { label: "Custom", color: "neutral" },
} as const satisfies TagMap;

/** garage.status (platform console and the garage profile). */
export const garageStatus = {
  pending: { label: "Pending Approval", color: "orange" },
  trial: { label: "Trial", color: "blue" },
  active: { label: "Active", color: "green" },
  inactive: { label: "Inactive", color: "neutral" },
  suspended: { label: "Suspended", color: "red" },
} as const satisfies TagMap;

/** A garage archived from the console (soft-deleted): kept, hidden, restorable. */
export const archivedTag = { label: "Archived", color: "neutral" } as const;

/** subscription.status. Past Due is overdue money: red. */
export const subscriptionStatus = {
  trialing: { label: "Trial", color: "blue" },
  active: { label: "Active", color: "green" },
  past_due: { label: "Past Due", color: "red" },
  cancelled: { label: "Cancelled", color: "neutral" },
  expired: { label: "Expired", color: "neutral" },
} as const satisfies TagMap;

/** Plan markers on the plan list and picker. */
export const planBadge = {
  popular: { label: "Popular", color: "neutral" },
  current: { label: "Current", color: "blue" },
} as const satisfies TagMap;

/** Change requests a garage sends for CarVolf approval. */
export const approvalStatus = {
  pending: { label: "Pending", color: "orange" },
  approved: { label: "Approved", color: "green" },
  rejected: { label: "Rejected", color: "red" },
} as const satisfies TagMap;

/** Shared master data rows (vehicles, services, parts, locations). */
export const masterStatus = {
  active: { label: "Active", color: "green" },
  inactive: { label: "Inactive", color: "neutral" },
  upcoming: { label: "Upcoming", color: "neutral" },
} as const satisfies TagMap;

/** A garage price compared with the master rate. */
export const priceSync = {
  matches: { label: "Matches", color: "green" },
  changed: { label: "Changed", color: "orange" },
} as const satisfies TagMap;

/** Notification severity. */
export const severityTag = {
  info: { label: "Info", color: "blue" },
  warning: { label: "Warning", color: "orange" },
  critical: { label: "Critical", color: "red" },
} as const satisfies TagMap;
