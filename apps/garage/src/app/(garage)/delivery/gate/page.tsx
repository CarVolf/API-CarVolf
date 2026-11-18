import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { GateView } from "@/features/delivery/gate-view";
import { findGatePassByNumber, findGatePassByToken } from "@/features/delivery/queries";
import { requireModule } from "@/server/auth/session";

export const metadata: Metadata = { title: "Gate" };

/**
 * Gate view. The printed QR opens /delivery/gate?token=…, so any camera app lands here while
 * signed in with the Delivery edit right; otherwise the guard sends the person to sign in.
 */
export default async function GatePage({ searchParams }: PageProps<"/delivery/gate">) {
  const ctx = await requireModule("delivery", "edit");
  const sp = await searchParams;
  await connection(); // OTP validity is relative to now
  const token = typeof sp.token === "string" ? sp.token : null;
  const gp = typeof sp.gp === "string" ? sp.gp.trim().toUpperCase().slice(0, 30) : null;
  const mode = token ? "scan" : gp ? "otp" : "idle";
  const lookup = token ? await findGatePassByToken(ctx, token) : gp ? await findGatePassByNumber(ctx, gp) : null;

  return (
    <>
      <PageHeader
        title="Gate"
        description="Scan the gate pass QR or enter the pass number and OTP. Release only on a green result."
        actions={
          <Button variant="secondary" size="large" nativeButton={false} render={<Link href="/delivery" />}>
            <ArrowLeft />
            Vehicle Delivery
          </Button>
        }
      />
      <GateView key={`${mode}:${lookup?.passId ?? gp ?? ""}`} mode={mode} lookup={lookup} token={token && lookup ? token : null} searched={gp} />
    </>
  );
}
