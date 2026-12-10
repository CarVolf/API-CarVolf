import type { Metadata } from "next";
import { ProfileView } from "@/features/account/profile-view";
import { requirePlatform } from "@bms-carvolf/core/server/auth/session";

export const metadata: Metadata = { title: "My Profile" };

/** Any console admin, whatever their areas. */
export default async function ConsoleProfilePage() {
  const ctx = await requirePlatform();
  return <ProfileView ctx={ctx} place="console" />;
}
