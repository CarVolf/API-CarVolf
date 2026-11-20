import Link from "next/link";
import { Store } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { MobileNav } from "./mobile-nav";
import { PageTransition } from "./page-transition";
import { ProfileMenu } from "./profile-menu";
import { ShowAt } from "./show-at";
import { SidebarNav } from "./sidebar-nav";

export type NavGroup = {
  label: string;
  /** `match`: the paths an item covers, for an item that stands for several pages. */
  items: { key: string; label: string; href: string; icon: React.ReactNode; match?: string[] }[];
};

type Props = {
  /**
   * The garage name or "Platform Console": beside the profile in the top bar from 1024px up,
   * under the logo in the sidebar (and the phone menu) below that, so it shows once.
   */
  context: string;
  /** Replaces the plain `context` label in the top bar, e.g. the garage name with a branch menu. */
  contextMenu?: React.ReactNode;
  groups: NavGroup[];
  /** `profileHref` adds My Profile to the profile menu. */
  user: { name: string; subtitle: string; profileHref?: string };
  /** Under the garage name in the sidebar below 1024px, e.g. the branch switcher. */
  switcher?: React.ReactNode;
  /** Beside the logo (sidebar) and in the phone top bar, e.g. the notifications bell. */
  notifications?: React.ReactNode;
  /** A strip above the content surface, e.g. the CarVolf support-mode notice with Exit. */
  banner?: React.ReactNode;
  children: React.ReactNode;
};

function SidebarContent({ context, groups, switcher, notifications }: Pick<Props, "context" | "groups" | "switcher" | "notifications">) {
  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-col gap-3 px-6 pt-6 pb-4">
        <div className="flex items-center justify-between gap-2">
          <Link href="/" aria-label="CarVolf Garage home">
            <Logo variant="light" eager className="w-36" />
          </Link>
          {notifications && (
            <ShowAt media="(min-width: 768px)">
              <div className="-mr-2">{notifications}</div>
            </ShowAt>
          )}
        </div>
        <p className="truncate txt-compact-xsmall text-ui-sidebar-label lg:hidden">{context}</p>
        {switcher && <div className="lg:hidden">{switcher}</div>}
      </div>
      <SidebarNav groups={groups} />
    </div>
  );
}

/**
 * CarVolf chrome: matte-black sidebar with the white wordmark, content surface with a top bar.
 * The top bar is each page's PageHeader (title and description, so they render with the page);
 * the profile menu is pinned to its right edge here, at every width.
 */
export function AppShell({ context, contextMenu, groups, user, switcher, notifications, banner, children }: Props) {
  return (
    <div className="flex min-h-screen flex-1 bg-ui-sidebar-bg">
      {/* First stop for keyboard users: past the sidebar's links straight to the page. */}
      <a
        href="#main-content"
        className="sr-only focus-visible:not-sr-only focus-visible:fixed focus-visible:top-2 focus-visible:left-2 focus-visible:z-50 focus-visible:rounded-control focus-visible:bg-ui-bg-base focus-visible:px-3 focus-visible:py-2 focus-visible:txt-compact-small-plus focus-visible:text-ui-fg-interactive focus-visible:ring-2 focus-visible:ring-ui-border-interactive"
      >
        Skip to Content
      </a>
      <aside data-sidebar className="sticky top-0 hidden h-screen w-64 shrink-0 md:block">
        <SidebarContent context={context} groups={groups} switcher={switcher} notifications={notifications} />
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header data-sidebar className="flex h-14 items-center justify-between gap-2 bg-ui-sidebar-bg px-3 md:hidden">
          <MobileNav>
            <SidebarContent context={context} groups={groups} switcher={switcher} />
          </MobileNav>
          <Logo variant="light" eager className="w-28" />
          {notifications ? <ShowAt media="(max-width: 767.98px)">{notifications}</ShowAt> : <span className="size-8" aria-hidden />}
        </header>
        {banner && <div className="md:mt-2 md:mr-2">{banner}</div>}
        <main id="main-content" tabIndex={-1} className="flex flex-1 flex-col bg-ui-bg-subtle outline-none md:my-2 md:mr-2 md:rounded-surface">
          <div className="relative flex flex-1 flex-col p-4 md:px-8 md:pt-7 md:pb-8">
            <div data-profile className="absolute top-3 right-3 z-10 flex items-center gap-3 md:right-6">
              <div className="hidden max-w-52 lg:block">
                {contextMenu ?? (
                  <p className="flex h-10 items-center gap-2 px-1.5 txt-compact-small-plus text-ui-fg-base">
                    <Store aria-hidden className="size-4 shrink-0 text-ui-fg-muted" />
                    <span className="truncate">{context}</span>
                  </p>
                )}
              </div>
              <span aria-hidden className="hidden h-6 w-px bg-ui-border-base lg:block" />
              <ProfileMenu user={user} />
            </div>
            <PageTransition>{children}</PageTransition>
          </div>
        </main>
      </div>
    </div>
  );
}
