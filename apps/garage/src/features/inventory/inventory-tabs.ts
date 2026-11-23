/** Primary tabs for Inventory (Parts Catalogue, Part In), for `PageTabs`. Purchase Orders has its own. */
export const INVENTORY_TABS = [
  { href: "/inventory/parts", label: "Parts Catalogue" },
  { href: "/inventory/part-in", label: "Part In" },
  { href: "/inventory/suppliers", label: "Suppliers" },
];

/**
 * Primary tabs for Purchase Orders (its own sidebar item) and Suppliers: Purchase Orders first,
 * so it is the default, without the Parts Catalogue (that's Inventory).
 */
export const PURCHASE_TABS = [
  { href: "/inventory/purchase-orders", label: "Purchase Orders" },
  { href: "/inventory/suppliers", label: "Suppliers" },
];
