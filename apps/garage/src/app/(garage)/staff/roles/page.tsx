import { redirect } from "next/navigation";

/** Roles live in Settings → Sync With CarVolf → Roles; old links land there. */
export default function OldRolesPage() {
  redirect("/settings?tab=sync&section=roles");
}
