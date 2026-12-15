/** Primary tabs for Inventory (Parts Catalogue, Suppliers), for `PageTabs`. Purchase Orders has its own. */
export const INVENTORY_TABS = [
  { href: "/inventory/parts", label: "Parts Catalogue" },
  { href: "/inventory/suppliers", label: "Suppliers" },
];

/** Primary tabs for Purchase Orders (its own sidebar item): orders, and Part In for everything received into stock. */
export const PURCHASE_TABS = [
  { href: "/inventory/purchase-orders", label: "Purchase Orders" },
  { href: "/inventory/part-in", label: "Part In" },
];
