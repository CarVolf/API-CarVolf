import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getContext, homeFor } from "@bms-carvolf/core/server/auth/session";

/** Entry point: garage staff → Overview, CarVolf admins → console, others → sign in. */
export default function Home() {
  return (
    <Suspense>
      <Route />
    </Suspense>
  );
}

async function Route(): Promise<null> {
  const ctx = await getContext();
  return redirect(ctx ? homeFor(ctx) : "/login");
}
