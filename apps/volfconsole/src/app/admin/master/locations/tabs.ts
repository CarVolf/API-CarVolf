import type { LocationStats } from "@bms-carvolf/core/features/platform/masters/location-queries";
import { formatNumber } from "@bms-carvolf/utils/format";

export const LOCATION_TABS = [
  { href: "/admin/master/locations", label: "States" },
  { href: "/admin/master/locations/cities", label: "Cities" },
];

export const locationSummary = (s: LocationStats) =>
  `${formatNumber(s.states)} states · ${formatNumber(s.territories)} union territories · ${formatNumber(s.cities)} cities. Used for addresses and GST place of supply.`;
