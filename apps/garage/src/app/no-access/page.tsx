import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { EmptyState } from "@/components/layout/empty-state";
import { buttonVariants } from "@/components/ui/button";
import { isModuleKey, moduleDef } from "@/config/modules";

export const metadata: Metadata = { title: "No Access" };

const REASONS: Record<string, { title: string; description: string }> = {
  garage: { title: "This garage isn't active", description: "It may be awaiting CarVolf approval, or it has been deactivated. Contact your garage owner or CarVolf support." },
  setup: { title: "Your account isn't set up yet", description: "Ask your Garage Admin to assign you a role and a branch." },
  none: { title: "You're not part of a garage", description: "Ask your Garage Admin to invite you, or sign in with a different account." },
};

export default function NoAccess({ searchParams }: PageProps<"/no-access">) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-8 bg-ui-bg-subtle p-6">
      <Logo variant="dark" className="w-40" />
      <div className="w-full max-w-md rounded-card hairline border-ui-border-base bg-ui-bg-base">
        <Suspense fallback={<div className="h-56" />}>
          <Message searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}

async function Message({ searchParams }: { searchParams: PageProps<"/no-access">["searchParams"] }) {
  const { reason, module } = await searchParams;
  const key = typeof module === "string" && isModuleKey(module) ? module : null;
  const copy = key
    ? { title: `You don't have access to ${moduleDef(key).label}`, description: "It isn't in your role or your garage's plan. Ask your Garage Admin if you need it." }
    : (REASONS[typeof reason === "string" ? reason : "none"] ?? REASONS.none!);

  return (
    <EmptyState
      icon={ShieldAlert}
      titleAs="h1"
      title={copy.title}
      description={copy.description}
      action={
        <div className="flex gap-2">
          {key && (
            <Link href="/" className={buttonVariants({ variant: "secondary" })}>
              Go to My Home
            </Link>
          )}
          <Link href="/login" className={buttonVariants({ variant: key ? "transparent" : "primary" })}>
            Sign In Again
          </Link>
        </div>
      }
    />
  );
}
