import { Suspense } from "react";
import Image from "next/image";
import { redirect } from "next/navigation";
import { getContext, homeFor } from "@bms-carvolf/core/server/auth/session";
import { BrandLogo } from "@/components/brand/brand-logo";
import banner from "../../../public/brand/login-banner.jpg";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="grid min-h-screen flex-1 bg-card lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <div className="relative m-2 hidden overflow-hidden rounded-[20px] bg-muted lg:block">
        <Image
          src={banner}
          alt="CarVolf Garage workshop front with a car in the service bay"
          fill
          preload
          placeholder="blur"
          sizes="(min-width: 1024px) 45vw, 0px"
          className="object-cover"
        />
      </div>
      <div className="flex flex-col items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-sm">
          <BrandLogo variant="dark" eager className="mb-10 w-44" />
          {children}
        </div>
        <Suspense>
          <RedirectIfSignedIn />
        </Suspense>
      </div>
    </div>
  );
}

/** Signed-in users who land on /login go to their own home. */
async function RedirectIfSignedIn() {
  const ctx = await getContext();
  if (ctx) redirect(homeFor(ctx));
  return null;
}
