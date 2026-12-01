import { MODULE_KEYS, RIGHTS, type ModuleKey, type Right } from "./modules";

/**
 * Default garage roles (product doc §02, decision D5). Copied into each garage at
 * onboarding (role.is_system = true); garages can then edit, duplicate or add roles.
 */
export type Permissions = Partial<Record<ModuleKey, Right[]>>;

const ALL: Right[] = [...RIGHTS];
const VIEW: Right[] = ["view"];
const VCE: Right[] = ["view", "create", "edit"];
const VCEX: Right[] = ["view", "create", "edit", "export"];

function grant(modules: ModuleKey[], rights: Right[]): Permissions {
  return Object.fromEntries(modules.map((m) => [m, rights]));
}

export type RoleTemplate = { key: string; name: string; description: string; permissions: Permissions };

export const ROLE_TEMPLATES: RoleTemplate[] = [
  {
    key: "garage_admin",
    name: "Garage Admin",
    description: "Full access to the garage. Every garage keeps at least one.",
    permissions: grant(MODULE_KEYS, ALL),
  },
  {
    key: "manager",
    name: "Garage Manager",
    description: "Runs daily operations; views branches and settings.",
    permissions: {
      ...grant(
        ["dashboard", "check_in", "inspections", "estimates", "job_sheets", "qc", "delivery", "rwr", "completed",
         "vehicles", "customers", "invoices", "payments", "inventory", "staff", "attendance", "reports", "documents",
         "pick_drop", "appointments", "leads", "workshop", "notifications"],
        VCEX,
      ),
      ...grant(["branches", "settings", "garage_profile", "subscription"], VIEW),
    },
  },
  {
    key: "service_advisor",
    name: "Service Advisor",
    description: "Creates Job Cards, checks vehicles in, raises estimates, talks to customers, follows up returns.",
    permissions: {
      ...grant(["check_in", "inspections", "estimates", "rwr", "vehicles", "customers", "appointments", "pick_drop", "leads"], VCE),
      ...grant(["dashboard", "delivery", "completed", "invoices", "inventory", "reports"], VIEW),
      // Create Job Card opens the visit and its sheet; technicians do the work (edit).
      job_sheets: ["view", "create"],
      delivery: VCE,
      payments: ["view", "create"],
    },
  },
  {
    key: "technician",
    name: "Technician",
    description: "Works on assigned job cards, updates progress and parts, marks work complete.",
    permissions: {
      job_sheets: ["view", "edit"],
      inspections: ["view", "edit"],
      ...grant(["vehicles", "inventory"], VIEW),
    },
  },
  {
    key: "qc_inspector",
    name: "QC Inspector",
    description: "Runs the pass/fail checklist before a vehicle can be completed.",
    permissions: {
      qc: VCE,
      ...grant(["job_sheets", "vehicles", "inspections"], VIEW),
    },
  },
  {
    key: "receptionist",
    name: "Receptionist",
    description: "Bookings, customer records, pick-up and drop requests.",
    permissions: {
      ...grant(["check_in", "customers", "vehicles", "appointments", "pick_drop", "leads"], VCE),
      ...grant(["dashboard", "estimates", "delivery"], VIEW),
    },
  },
  {
    key: "store_keeper",
    name: "Store Keeper",
    description: "Parts catalogue, stock updates, purchase orders, suppliers.",
    permissions: {
      inventory: [...VCEX, "delete"],
      job_sheets: VIEW,
    },
  },
  {
    key: "accountant",
    name: "Accountant",
    description: "Invoices, payments, outstanding dues, tax reports.",
    permissions: {
      ...grant(["invoices", "payments"], [...VCEX, "delete"]),
      ...grant(["reports", "documents", "attendance"], ["view", "export"]),
      ...grant(["dashboard", "customers", "completed", "inventory", "settings"], VIEW),
    },
  },
];

export function roleTemplate(key: string): RoleTemplate | undefined {
  return ROLE_TEMPLATES.find((t) => t.key === key);
}
