import { RouteTabs } from "@/components/layout/route-tabs";

/** Section tabs for the inventory list pages; rendered under each page's title. */
export function InventoryTabs() {
  return (
    <RouteTabs
      label="Inventory sections"
      tabs={[
        { href: "/inventory", label: "Overview" },
        { href: "/inventory/parts", label: "Parts Catalogue" },
        { href: "/inventory/purchase-orders", label: "Purchase Orders" },
        { href: "/inventory/suppliers", label: "Suppliers" },
      ]}
    />
  );
}
