import { apiRoute, readJson } from "@/server/api/handler";
import { createdFrom, overDefaults } from "@/server/api/forms";
import { assertCan } from "@/server/auth/session";
import { saveInvoice } from "@/features/invoices/actions";
import type { InvoiceInput } from "@/features/invoices/schemas";

const BLANK: InvoiceInput = {
  customerId: "",
  vehicleId: "",
  jobInvoice: false,
  customerGstin: "",
  placeOfSupplyStateId: "",
  withGst: true,
  lines: [],
  dueDate: "",
  notes: "",
  terms: "",
  intent: "draft",
};

/**
 * POST /api/v1/invoices: a counter sale (parts or services sold without a job card) at the chosen
 * branch, through the web's saveInvoice (invoices/create; intent "issue" also needs invoices/edit).
 * 201 { id, number }: number is null for a draft. Job invoices are drafted on the web when QC passes.
 */
export const POST = apiRoute(async (request) => {
  await assertCan("invoices", "create");
  const input = overDefaults(BLANK, await readJson(request));
  return createdFrom(await saveInvoice(null, { ...input, jobInvoice: false }));
});
