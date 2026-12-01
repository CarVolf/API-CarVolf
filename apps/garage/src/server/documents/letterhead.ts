import "server-only";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/server/db";
import { branch, city, garage, state } from "@bms-carvolf/database/schema";
import { getDocumentSettings } from "@/features/settings/settings-store";
import { getBrandAssets } from "@/features/platform/branding/queries";
import type { DocumentIssuer } from "@/components/documents/document";

/*
 * The one letterhead query behind every printed document (invoice, receipt, estimate, job
 * sheet, inspection report, PO, gate pass, RWR report). The caller has already passed its own
 * module guard and passes the garage id from its session, so the branch is always scoped to
 * that garage. Branch contact details win over the garage's; the address includes city and state.
 */

export type Letterhead = Awaited<ReturnType<typeof letterhead>>;

export async function letterhead(garageId: string, branchId: string) {
  const [[g], [b], [main], settings, brand] = await Promise.all([
    db
      .select({ name: garage.name, legalName: garage.legalName, gstin: garage.gstin, pan: garage.pan, phone: garage.phone, email: garage.email, website: garage.website, logoKey: garage.logoKey })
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
    // The main branch's UPI ID covers branches that haven't set their own.
    db
      .select({ upiId: branch.upiId })
      .from(branch)
      .where(and(eq(branch.garageId, garageId), eq(branch.isPrimary, true), isNull(branch.deletedAt))),
    getDocumentSettings(garageId),
    getBrandAssets(),
  ]);
  const br = b ?? null;
  const address = br ? [br.addressLine1, br.addressLine2, [br.city, br.state].filter(Boolean).join(", "), br.pincode].filter(Boolean).join(", ") || null : null;
  const issuer = {
    name: g!.name,
    legalName: g!.legalName,
    branch: br?.name ?? null,
    // The garage's own icon, else the Super Admin's default garage icon, else the brand logo.
    logoUrl: g!.logoKey ?? brand.garageIcon ?? brand.brandLogoLight ?? null,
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
    /** For Scan to Pay: this branch's UPI ID, else the main branch's. */
    upiId: br?.upiId?.trim() || main?.upiId?.trim() || null,
    settings,
  };
}
