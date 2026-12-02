import { formatNumber } from "@bms-carvolf/utils/format";

export const PARTS_TABS = [
  { href: "/admin/master/parts", label: "Categories" },
  { href: "/admin/master/parts/brands", label: "Brands" },
];

export const partsSummary = (s: { categories: number; brands: number; oem: number }) =>
  `${formatNumber(s.categories)} shared categories · ${formatNumber(s.brands)} brands (${formatNumber(s.oem)} OEM). Garages pick from these and may add their own.`;
