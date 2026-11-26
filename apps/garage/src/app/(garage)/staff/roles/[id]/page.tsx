import { redirect } from "next/navigation";

/** Role pages moved under Settings → Roles; old links land on the same role there. */
export default async function OldRolePage({ params, searchParams }: PageProps<"/staff/roles/[id]">) {
  const { id } = await params;
  const { tab } = await searchParams;
  redirect(`/settings/roles/${encodeURIComponent(id)}${tab === "staff" ? "?tab=staff" : ""}`);
}
