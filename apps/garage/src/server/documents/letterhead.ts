import "server-only";
import { and, eq } from "drizzle-orm";
import { db } from "@/server/db";
import { branch, city, garage, state } from "@/server/db/schema";
import { getDocumentSettings } from "@/features/settings/settings-store";
import type { DocumentIssuer } from "@/components/documents/document";

/*
 * The one letterhead query behind every printed document (invoice, receipt, estimate, job
 * sheet, inspection report, PO, gate pass, RWR report). The caller has already passed its own
 * module guard and passes the garage id from its session, so the branch is always scoped to
 * that garage. Branch contact details win over the garage's; the address includes city and state.
 */

export type Letterhead = Awaited<ReturnType<typeof letterhead>>;

export async function letterhead(garageId: string, branchId: string) {
  const [[g], [b], settings] = await Promise.all([
    db
      .select({ name: garage.name, legalName: garage.legalName, gstin: garage.gstin, pan: garage.pan, phone: garage.phone, email: garage.email, website: garage.website })
      .from(garage)
      .where(eq(garage.id, garageId)),
    db
      .select({
        name: branch.name,
        gstin: branch.gstin,
        addressLine1: branch.addressLine1,
        addressLine2: branch.addressLine2,
        pincode: branch.pincode,
        phone: branch.phone,
        email: branch.email,
        upiId: branch.upiId,
        city: city.name,
        state: state.name,
      })
      .from(branch)
      .leftJoin(city, eq(city.id, branch.cityId))
      .leftJoin(state, eq(state.id, branch.stateId))
      .where(and(eq(branch.id, branchId), eq(branch.garageId, garageId))),
    getDocumentSettings(garageId),
  ]);
  const br = b ?? null;
  const address = br ? [br.addressLine1, br.addressLine2, [br.city, br.state].filter(Boolean).join(", "), br.pincode].filter(Boolean).join(", ") || null : null;
  const issuer = {
    name: g!.name,
    legalName: g!.legalName,
    address,
    phone: br?.phone ?? g!.phone,
    email: br?.email ?? g!.email,
    website: g!.website,
    gstin: br?.gstin ?? g!.gstin,
  } satisfies DocumentIssuer;
  return {
    /** Who issues the document: the garage, with the branch's contact details. */
    issuer,
    garage: g!,
    branchName: br?.name ?? null,
    pan: g!.pan,
    upiId: br?.upiId?.trim() || null,
    settings,
  };
}

/** Issuer line for branch documents (job card, RWR report): "Garage · Branch". */
export function branchIssuer(lh: Letterhead): DocumentIssuer {
  const suffix = lh.branchName ? ` · ${lh.branchName}` : "";
  return {
    ...lh.issuer,
    name: `${lh.issuer.name}${suffix}`,
    legalName: lh.issuer.legalName ? `${lh.issuer.legalName}${suffix}` : null,
  };
}
