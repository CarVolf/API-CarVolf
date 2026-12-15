import type { Metadata } from "next";
import { ProfileView } from "@/features/account/profile-view";
import { requireGarage } from "@bms-carvolf/core/server/auth/session";

export const metadata: Metadata = { title: "My Profile" };

/** Every role has a profile: no module check beyond being signed in to a garage. */
export default async function GarageProfilePage() {
  const ctx = await requireGarage();
  return <ProfileView ctx={ctx} place="garage" />;
}
