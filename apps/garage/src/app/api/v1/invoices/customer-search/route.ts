import { apiRoute, fromAction, readJson } from "@/server/api/handler";
import { searchText } from "@/server/api/forms";
import { searchBillingCustomers } from "@/features/invoices/actions";

/** POST /api/v1/invoices/customer-search with { "q": "…" }: counter-sale customers by name, mobile or code (invoices/create). */
export const POST = apiRoute(async (request) => fromAction(await searchBillingCustomers(searchText(await readJson(request)))));
