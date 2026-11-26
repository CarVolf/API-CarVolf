import { redirect } from "next/navigation";

/** Roles moved to Settings → Roles; old links land there. */
export default function OldRolesPage() {
  redirect("/settings?tab=roles");
}
