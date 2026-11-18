import Link from "next/link";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { Logo } from "@/components/brand/logo";
import { MobileNav } from "./mobile-nav";
import { NavLink } from "./nav-link";
import { PageTransition } from "./page-transition";
import { ShowAt } from "./show-at";

export type NavGroup = { label: string; items: { key: string; label: string; href: string; icon: React.ReactNode }[] };

type Props = {
  /** Small label under the logo, e.g. the garage name or "Platform Console". */
  context: string;
  groups: NavGroup[];
  user: { name: string; subtitle: string };
  /** Under the garage name in the sidebar, e.g. the branch switcher. */
  switcher?: React.ReactNode;
  /** Beside the logo (sidebar) and in the phone top bar, e.g. the notifications bell. */
  notifications?: React.ReactNode;
  children: React.ReactNode;
};

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join("");
}

function SidebarContent({ context, groups, user, switcher, notifications }: Pick<Props, "context" | "groups" | "user" | "switcher" | "notifications">) {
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
        <p className="truncate txt-compact-xsmall text-ui-sidebar-label">{context}</p>
        {switcher}
      </div>
      <nav aria-label="Main" className="flex flex-1 flex-col gap-4 overflow-y-auto px-3 pb-4">
        {groups.map((group) => (
          <div key={group.label} className="flex flex-col gap-0.5">
            <p className="px-3 pb-1 txt-compact-xsmall-plus tracking-wide text-ui-sidebar-label uppercase">{group.label}</p>
            {group.items.map((item) => (
              <NavLink key={item.key} href={item.href} icon={item.icon}>
                {item.label}
              </NavLink>
            ))}
          </div>
        ))}
      </nav>
      <div className="mx-3 mb-3 flex flex-col gap-2 hairline-t border-ui-sidebar-divider px-1 pt-3">
        <div className="flex items-center gap-3 px-2">
          <span
            aria-hidden
            className="flex size-9 shrink-0 items-center justify-center rounded-full bg-ui-sidebar-active-bg txt-compact-small-plus text-ui-sidebar-active-fg"
          >
            {initials(user.name)}
          </span>
          <div className="min-w-0">
            <p className="truncate txt-compact-small-plus text-ui-sidebar-fg-strong">{user.name}</p>
            <p className="truncate txt-compact-xsmall text-ui-sidebar-label">{user.subtitle}</p>
          </div>
        </div>
        <SignOutButton tone="sidebar" />
      </div>
    </div>
  );
}

/** CarVolf chrome: matte-black sidebar with the white wordmark, header bar on the content surface. */
export function AppShell({ context, groups, user, switcher, notifications, children }: Props) {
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
        <SidebarContent context={context} groups={groups} user={user} switcher={switcher} notifications={notifications} />
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header data-sidebar className="flex h-14 items-center justify-between gap-2 bg-ui-sidebar-bg px-3 md:hidden">
          <MobileNav>
            <SidebarContent context={context} groups={groups} user={user} switcher={switcher} />
          </MobileNav>
          <Logo variant="light" eager className="w-28" />
          {notifications ? <ShowAt media="(max-width: 767.98px)">{notifications}</ShowAt> : <span className="size-8" aria-hidden />}
        </header>
        <main id="main-content" tabIndex={-1} className="flex flex-1 flex-col bg-ui-bg-subtle outline-none md:my-2 md:mr-2 md:rounded-surface">
          <div className="flex flex-1 flex-col p-4 md:px-8 md:pt-7 md:pb-8">
            <PageTransition>{children}</PageTransition>
          </div>
        </main>
      </div>
    </div>
  );
}
