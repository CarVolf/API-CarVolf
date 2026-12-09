import { apiRoute, fromAction, readJson } from "@/server/api/handler";
import { saveInvoice } from "@/features/invoices/actions";
import type { InvoiceInput } from "@/features/invoices/schemas";

/** POST /api/v1/invoices saves a new counter sale or job invoice draft, optionally issuing it. */
export const POST = apiRoute(async (request) => {
  const body = await readJson(request);
  const invoiceId = body.invoiceId === undefined ? null : body.invoiceId;
  if ((invoiceId !== null && typeof invoiceId !== "string") || !body.input || typeof body.input !== "object" || Array.isArray(body.input)) {
    return fromAction({ ok: false, message: "Send invoice input and an optional invoiceId." });
  }
  return fromAction(await saveInvoice(invoiceId as string | null, body.input as InvoiceInput), 201);
});
