import { pathId, query, SECURITY } from "../components";
import type { Operation, Parameter, Paths, Response } from "../types";

/*
 * The web apps' downloads, uploads and files: /api/files/<page path>. Browsers use the page's own
 * address (/customers/export), which the web app forwards here with its session cookie
 * (BMS-CarVolf, next.config.ts). Answers are files, or plain text when refused.
 */

const TAG = "Service · Web files";

const text = (description: string): Response => ({ description, content: { "text/plain": { schema: { type: "string" } } } });

const refusals: Record<string, Response> = {
  "307": { description: "No session cookie (to the web app's /login), or a garage file asked for through the console outside support mode (to /admin)." },
  "403": text("The person doesn't have the right."),
  "429": text("Too many exports by this person; Retry-After says how long to wait."),
};

const csv: Response = {
  description: "The CSV file, dated in its name (Content-Disposition: attachment). At most 5,000 rows.",
  content: { "text/csv": { schema: { type: "string" } } },
};

const param = (p: { name: string; description: string }): Parameter => query(p.name, { type: "string" }, p.description);

const download = (o: Pick<Operation, "summary" | "description" | "operationId"> & Partial<Operation>): Operation => ({
  tags: [TAG],
  security: SECURITY.cookie,
  responses: { "200": csv, ...refusals },
  ...o,
});

/** List exports: the list's own filters, without paging. */
const LISTS: { path: string; id: string; title: string; right: string; params: { name: string; description: string }[] }[] = [
  { path: "attendance/leave/export", id: "LeaveRequests", title: "Leave requests", right: "attendance:export", params: [{ name: "tab", description: "Status tab on screen; pending when missing." }] },
  { path: "attendance/register/export", id: "AttendanceRegister", title: "Attendance register", right: "attendance:export", params: [{ name: "month", description: "Month as YYYY-MM." }] },
  { path: "completed/export", id: "CompletedJobs", title: "Completed jobs", right: "completed:export", params: [] },
  { path: "customers/export", id: "Customers", title: "Customers", right: "customers:export", params: [{ name: "q", description: "Search text." }, { name: "type", description: "Customer type." }, { name: "sort", description: "Sort key; a leading \"-\" sorts descending." }] },
  { path: "delivery/export", id: "Deliveries", title: "Deliveries", right: "delivery:export", params: [] },
  { path: "estimates/export", id: "Estimates", title: "Estimates", right: "estimates:export", params: [{ name: "q", description: "Search text." }, { name: "status", description: "The list's view; every status when missing." }, { name: "sort", description: "Sort key; a leading \"-\" sorts descending." }] },
  { path: "inventory/parts/export", id: "Parts", title: "Parts", right: "inventory:export", params: [] },
  { path: "inventory/purchase-orders/export", id: "PurchaseOrders", title: "Purchase orders", right: "inventory:export", params: [] },
  { path: "inventory/suppliers/export", id: "Suppliers", title: "Suppliers", right: "inventory:export", params: [] },
  { path: "invoices/export", id: "Invoices", title: "Invoices", right: "invoices:export", params: [] },
  { path: "job-sheets/export", id: "JobCards", title: "Job cards", right: "job_sheets:export", params: [] },
  { path: "overview/export", id: "Overview", title: "Dashboard overview", right: "dashboard:export", params: [{ name: "period", description: "Overview period." }, { name: "branch", description: "Branch id, or all." }, { name: "line", description: "Product line, where the branch has more than one." }] },
  { path: "payments/export", id: "Payments", title: "Payments", right: "payments:export", params: [] },
  { path: "qc/history/export", id: "QcHistory", title: "QC history", right: "qc:export", params: [] },
  { path: "rwr/export", id: "Rwr", title: "Returned without repair", right: "rwr:export", params: [] },
  { path: "staff/export", id: "Staff", title: "Staff", right: "staff:export", params: [] },
  { path: "vehicles/export", id: "Vehicles", title: "Vehicles", right: "vehicles:export", params: [] },
];

const lists: Paths = Object.fromEntries(
  LISTS.map((l) => [
    `/api/files/${l.path}`,
    {
      get: download({
        summary: `${l.title} CSV`,
        description: `${l.title} as CSV, with the list's own filters from its page address. Needs ${l.right}. Logged as an export.`,
        operationId: `webExport${l.id}`,
        ...(l.params.length ? { parameters: l.params.map(param) } : {}),
      }),
    },
  ]),
);

export const filePaths: Paths = {
  ...lists,
  "/api/files/reports/{report}/export": {
    get: download({
      summary: "Report CSV",
      description: "One report as CSV. Needs reports:export and view on the report's source module. Logged as an export.",
      operationId: "webExportReport",
      parameters: [
        { name: "report", in: "path", required: true, description: "sales, collections, gst, stock or turnaround.", schema: { type: "string" } },
        param({ name: "period", description: "Report period." }),
        param({ name: "branch", description: "Branch id, or all." }),
        param({ name: "section", description: "GST only: one GSTR-1 table (b2b, b2cl, b2cs, exemp, hsnb2b, hsnb2c, docs)." }),
      ],
      responses: { "200": csv, ...refusals, "404": text("No such report or GSTR-1 table.") },
    }),
  },
  "/api/files/admin/garages/export": {
    get: download({
      summary: "Garages CSV",
      description: "Console: garages with the list's filters. Needs the Garages area. Logged as an export.",
      operationId: "webExportGarages",
      parameters: [param({ name: "q", description: "Search text." }), param({ name: "status", description: "Garage status." }), param({ name: "plan", description: "Plan." }), param({ name: "city", description: "City." })],
    }),
  },
  "/api/files/admin/master/export/{kind}": {
    get: download({
      summary: "Master list CSV",
      description: "Console: a whole master list in its import columns, to edit and import back. Needs the list's area. Logged as an export.",
      operationId: "webExportMasterList",
      parameters: [{ name: "kind", in: "path", required: true, description: "The master list.", schema: { type: "string" } }],
      responses: { "200": csv, ...refusals, "404": text("No such list.") },
    }),
  },
  "/api/files/admin/master/inventory/template": {
    get: download({
      summary: "Inventory Master template",
      description: "Console: the bulk-update workbook with every current item. Super Admin with the Parts Master area. Logged as an export.",
      operationId: "webInventoryTemplate",
      responses: {
        "200": { description: "The workbook.", content: { "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": { schema: { type: "string", format: "binary" } } } },
        ...refusals,
      },
    }),
  },
  "/api/files/admin/approvals/{id}/file": {
    get: download({
      summary: "Approval file",
      description: "Console: the supporting file on an approval decision, shown in the browser. Needs the Approvals area; anyone else gets 404.",
      operationId: "webApprovalFile",
      parameters: [pathId("id", "The change request.")],
      responses: {
        "200": { description: "The PDF or image, inline.", content: { "application/octet-stream": { schema: { type: "string", format: "binary" } } } },
        "307": refusals["307"]!,
        "404": text("No such file, or no right to it."),
      },
    }),
  },
  "/api/files/admin/emails/attachments": {
    post: {
      tags: [TAG],
      summary: "Attach a file to an owner email",
      description:
        "Console, Super Admin only. With file storage set up, answers Vercel Blob's client-upload request with a one-time permission (10 MB, no images) and the browser uploads straight to storage. Without it, outside production, takes the file as form data.",
      operationId: "webEmailAttachment",
      security: SECURITY.cookie,
      requestBody: {
        required: true,
        content: {
          "application/json": { schema: { type: "object", additionalProperties: true } },
          "multipart/form-data": { schema: { type: "object", properties: { file: { type: "string", format: "binary" } } } },
        },
      },
      responses: {
        "200": { description: "The upload permission, or `{ url }` for a file kept locally.", content: { "application/json": { schema: { type: "object", additionalProperties: true } } } },
        "307": refusals["307"]!,
        "400": { description: "`{ error }`: the file can't be attached.", content: { "application/json": { schema: { type: "object", properties: { error: { type: "string" } } } } } },
        "403": { description: "`{ error }`: not a Super Admin.", content: { "application/json": { schema: { type: "object", properties: { error: { type: "string" } } } } } },
        "503": { description: "`{ error }`: file storage isn't set up.", content: { "application/json": { schema: { type: "object", properties: { error: { type: "string" } } } } } },
      },
    },
  },
};
