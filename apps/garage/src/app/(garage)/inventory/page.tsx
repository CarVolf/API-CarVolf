import { redirect } from "next/navigation";
import { requireModule } from "@bms-carvolf/core/server/auth/session";

/** Inventory opens on the parts list; old links to /inventory land there. */
export default async function InventoryPage() {
  await requireModule("inventory");
  redirect("/inventory/parts");
}
