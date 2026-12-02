import { Download } from "lucide-react";
import { Button } from "@bms-carvolf/ui/button";
import { can, type Access } from "@bms-carvolf/authorization/access";
import type { ModuleKey } from "@bms-carvolf/config/modules";

type Params = URLSearchParams | Record<string, string | string[] | undefined>;

/**
 * "Export CSV" in a list's page header. Links to the list's export route with the page's
 * current search params (search, filters, sort, tab), minus pagination, so the file matches
 * the list. With `module` it renders only when the person has `module`.export; the route
 * re-checks the right, so hiding the button is not the security check.
 * Works in server and client components (no hooks).
 */
export function ExportCsvButton({
  href,
  params,
  access,
  module,
  iconOnly = false,
}: {
  href: string;
  params?: Params;
  access?: Access | null;
  module?: ModuleKey;
  /** Download icon only (named "Export CSV" for screen readers and on hover). */
  iconOnly?: boolean;
}) {
  if (module && !can(access, module, "export")) return null;
  const qs = exportQuery(params);
  return (
    <Button variant="outline" size={iconOnly ? "icon" : undefined} asChild>
      <a href={qs ? `${href}?${qs}` : href} download aria-label={iconOnly ? "Export CSV" : undefined} title={iconOnly ? "Export CSV" : undefined}>
        <Download />
        {/* Below 1280px the label hides so the tabs row (tabs, filters, buttons) fits; it stays for screen readers. */}
        {!iconOnly && <span className="sr-only xl:not-sr-only">Export CSV</span>}
      </a>
    </Button>
  );
}

/** The list's search params without page and size. */
export function exportQuery(params: Params | undefined): string {
  if (!params) return "";
  const out = new URLSearchParams();
  const entries: [string, string | string[] | undefined][] = params instanceof URLSearchParams ? [...params.entries()] : Object.entries(params);
  for (const [k, v] of entries) {
    if (k === "page" || k === "size" || v == null) continue;
    for (const one of Array.isArray(v) ? v : [v]) if (one !== "") out.append(k, one);
  }
  return out.toString();
}
