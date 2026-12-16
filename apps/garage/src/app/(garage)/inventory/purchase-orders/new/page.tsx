import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { PurchaseOrderForm } from "@/features/inventory/purchase-orders/po-form";
import { purchaseOrderFormOptions } from "@bms-carvolf/core/features/inventory/purchase-orders/queries";
import { paiseToInput, suggestReorderQty, type PurchaseOrderInput } from "@bms-carvolf/core/features/inventory/purchase-orders/schemas";
import { can } from "@bms-carvolf/authorization/access";
import { requireModule } from "@bms-carvolf/core/server/auth/session";

export const metadata: Metadata = { title: "Create Purchase Order" };

/** ?part=<id> prefills one line (Overview "Reorder"); ?supplier=<id> preselects the supplier. */
export default async function NewPurchaseOrderPage({ searchParams }: PageProps<"/inventory/purchase-orders/new">) {
  const ctx = await requireModule("inventory", "create");
  const sp = await searchParams;
  const options = await purchaseOrderFormOptions();
  const partId = typeof sp.part === "string" ? sp.part : undefined;
  const supplierId = typeof sp.supplier === "string" ? sp.supplier : undefined;

  const active = options.suppliers.filter((s) => s.isActive);
  const supplier = active.find((s) => s.id === supplierId) ?? active.find((s) => s.isDefault);
  const prefill = partId ? options.parts.find((p) => p.id === partId) : undefined;

  const defaults: PurchaseOrderInput = {
    supplierId: supplier?.id ?? "",
    branchId: options.defaultBranchId,
    expectedDate: "",
    paymentTermsDays: supplier?.paymentTermsDays != null ? String(supplier.paymentTermsDays) : "",
    notes: "",
    intent: "draft",
    lines: [
      prefill
        ? {
            partId: prefill.id,
            quantity: options.trackQuantity ? suggestReorderQty({ available: prefill.available[options.defaultBranchId], reorderLevel: prefill.reorderLevel, maxLevel: prefill.maxLevel }) : "1",
            unitCost: paiseToInput(prefill.purchasePrice),
            taxRate: String(prefill.taxRate),
          }
        : { partId: "", quantity: "1", unitCost: "", taxRate: "1800" },
    ],
  };

  return (
    <>
      <PageHeader back="/inventory/purchase-orders" title="Create Purchase Order" description="Unit costs can be left for the supplier to fill." />
      <PurchaseOrderForm options={options} defaults={defaults} canPlace={can(ctx.access, "inventory", "edit")} />
    </>
  );
}
