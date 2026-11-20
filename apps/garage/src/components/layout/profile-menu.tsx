"use client";

import { useRouter } from "next/navigation";
import { ChevronDown, LogOut, UserRound } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { signOut } from "@/lib/auth-client";

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join("");
}

/**
 * The signed-in person, at the right of the top bar: initials always, name and role from 768px
 * up. Opens a menu with My Profile and Sign Out.
 */
export function ProfileMenu({ user }: { user: { name: string; subtitle: string; profileHref?: string } }) {
  const router = useRouter();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Account: ${user.name}, ${user.subtitle}`}
        className="flex h-10 items-center gap-2.5 rounded-control-lg px-1.5 text-left outline-none transition-colors duration-[120ms] ease-standard hover:bg-ui-bg-base-hover focus-visible:ring-2 focus-visible:ring-ui-border-interactive data-popup-open:bg-ui-bg-base-hover md:pr-2.5"
      >
        <span
          aria-hidden
          className="flex size-8 shrink-0 items-center justify-center rounded-full bg-ui-bg-interactive txt-compact-xsmall-plus text-ui-fg-on-color"
        >
          {initials(user.name)}
        </span>
        <span className="hidden max-w-44 min-w-0 md:block">
          <span className="block truncate txt-compact-small-plus text-ui-fg-base">{user.name}</span>
          <span className="block truncate txt-compact-xsmall text-ui-fg-subtle">{user.subtitle}</span>
        </span>
        <ChevronDown aria-hidden className="hidden size-4 text-ui-fg-muted md:block" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="flex flex-col gap-0.5 px-2 py-1.5">
            <span className="truncate txt-compact-small-plus text-ui-fg-base">{user.name}</span>
            <span className="truncate txt-compact-xsmall text-ui-fg-subtle">{user.subtitle}</span>
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        {user.profileHref && (
          <DropdownMenuItem onClick={() => router.push(user.profileHref!)}>
            <UserRound />
            My Profile
          </DropdownMenuItem>
        )}
        <DropdownMenuItem
          onClick={async () => {
            await signOut();
            router.replace("/login");
            router.refresh();
          }}
        >
          <LogOut />
          Sign Out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
