"use client";

import { usePathname, useRouter } from "next/navigation";
import { nextStepFor } from "./next-step";

/**
 * After a step on a visit is done, open the visit where it now waits (QC, Payments, Ready to
 * Deliver…). Stays and refreshes when it's still on this page or the next screen isn't open
 * to this person.
 */
export function useNextStep() {
  const router = useRouter();
  const pathname = usePathname();
  return async function goNext(ref: { jobId: string } | { workOrderId: string }) {
    const href = await nextStepFor(ref).catch(() => null);
    if (href && href.split("?")[0] !== pathname) router.push(href);
    else router.refresh();
  };
}
