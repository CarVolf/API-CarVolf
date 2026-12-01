import { redirect } from "next/navigation";

/**
 * The customer list is part of Vehicles & Customers (/vehicles), so old links and bookmarks land
 * there with their search and filters (?new=1 still opens Add Customer there). Customer pages
 * (/customers/[id]) stay.
 */
export default async function CustomersPage({ searchParams }: PageProps<"/customers">) {
  const sp = await searchParams;
  const qs = new URLSearchParams(
    Object.entries(sp).flatMap(([k, v]) => (v === undefined ? [] : (Array.isArray(v) ? v : [v]).map((x) => [k, x]))),
  ).toString();
  redirect(qs ? `/vehicles?${qs}` : "/vehicles");
}
