import { redirect } from "next/navigation";

/** Plan Availability moved to Plans → Plan Services. */
export default function MovedPlanAvailability() {
  redirect("/admin/plans/services");
}
