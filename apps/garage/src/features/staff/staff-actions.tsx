"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Copy, KeyRound, Pencil, Plus, Power, PowerOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Presence } from "@/components/ui/presence";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { giveLoginAccess, setStaffStatus } from "./actions";
import type { StaffFormOptions } from "./queries";
import type { LoginLink, StaffInput } from "./schemas";
import { StaffForm, type StaffFormRights } from "./staff-form";
import { useKept } from "@/components/ui/presence-for";

/** Shows a one-time set-password link (or the "already has a password" note) once. */
export function LoginLinkDialog({ name, link, onClose }: { name: string; link: LoginLink | null; onClose: () => void }) {
  // Keep showing the last value while the dialog fades out after it is cleared.
  const keptLink = useKept(link);
  return (
    <Dialog open={link !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Login Access for {name}</DialogTitle>
          <DialogDescription>{keptLink?.message}</DialogDescription>
        </DialogHeader>
        {keptLink?.url && (
          <div className="flex gap-2">
            <Input aria-label="Set-password keptLink" readOnly value={keptLink.url} className="font-mono" onFocus={(e) => e.currentTarget.select()} />
            <Button
              variant="secondary"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(keptLink.url!);
                  toast.success("Link copied.");
                } catch {
                  toast.error("Couldn't copy. Select the keptLink and copy it manually.");
                }
              }}
            >
              <Copy />
              Copy Link
            </Button>
          </div>
        )}
        {keptLink?.url && <p className="txt-compact-xsmall text-ui-fg-muted">The keptLink isn&apos;t shown again. Use Reset Access to make a new one.</p>}
        <DialogFooter>
          <DialogClose render={<Button />}>Done</DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** "Add Staff" on the directory. Disabled at the plan's staff limit. */
export function AddStaffButton({ options, rights, disabled, variant = "primary" }: { options: StaffFormOptions; rights: StaffFormRights; disabled?: boolean; variant?: "primary" | "secondary" }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [created, setCreated] = useState<{ id: string; name: string; login: LoginLink } | null>(null);
  return (
    <>
      <Button variant={variant} onClick={() => setOpen(true)} disabled={disabled}>
        <Plus />
        Add Staff
      </Button>
      <Presence open={open}>
        {(o) => (
          <StaffForm
            open={o}
            onOpenChange={setOpen}
            options={options}
            rights={rights}
            onCreated={(r) => {
              if (r.login) setCreated({ id: r.id, name: r.name, login: r.login });
              else router.push(`/staff/${r.id}`);
            }}
          />
        )}
      </Presence>
      <LoginLinkDialog
        name={created?.name ?? ""}
        link={created?.login ?? null}
        onClose={() => {
          const id = created?.id;
          setCreated(null);
          if (id) router.push(`/staff/${id}`);
        }}
      />
    </>
  );
}

/** Profile header actions, each shown only with the right. */
export function StaffProfileActions({
  staffId,
  name,
  status,
  login,
  hasEmail,
  defaults,
  options,
  rights,
  can,
}: {
  staffId: string;
  name: string;
  status: "active" | "invited" | "disabled";
  login: "active" | "pending" | "none";
  hasEmail: boolean;
  defaults: Partial<StaffInput>;
  options: StaffFormOptions;
  rights: StaffFormRights;
  can: { edit: boolean; access: boolean; manage: boolean };
}) {
  const router = useRouter();
  const [editOpen, setEditOpen] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);
  const [accessOpen, setAccessOpen] = useState(false);
  const [link, setLink] = useState<LoginLink | null>(null);
  const [pending, startTransition] = useTransition();
  const active = status === "active";
  const accessLabel = login === "none" ? "Give Login Access" : "Reset Access";

  function runAccess() {
    startTransition(async () => {
      const r = await giveLoginAccess(staffId);
      setAccessOpen(false);
      if (!r.ok) {
        toast.error(r.message);
        return;
      }
      setLink(r.data);
      router.refresh();
    });
  }

  function runStatus() {
    startTransition(async () => {
      const r = await setStaffStatus(staffId, active ? "disabled" : "active");
      setStatusOpen(false);
      if (!r.ok) {
        toast.error(r.message);
        return;
      }
      toast.success(r.message);
      router.refresh();
    });
  }

  return (
    <>
      {can.edit && can.manage && (
        <Button variant="transparent" onClick={() => setStatusOpen(true)}>
          {active ? <PowerOff /> : <Power />}
          {active ? "Deactivate" : "Activate"}
        </Button>
      )}
      {can.access && active && (
        <Button
          variant="secondary"
          onClick={() => (hasEmail ? setAccessOpen(true) : toast.error("Add an email first. It becomes their sign-in ID."))}
        >
          <KeyRound />
          {accessLabel}
        </Button>
      )}
      {can.edit && can.manage && (
        <Button variant="secondary" onClick={() => setEditOpen(true)}>
          <Pencil />
          Edit
        </Button>
      )}
      <Presence open={editOpen}>
        {(o) => (
          <StaffForm
            open={o}
            onOpenChange={setEditOpen}
            options={options}
            rights={rights}
            staffId={staffId}
            defaults={defaults}
            emailLocked={login !== "none"}
          />
        )}
      </Presence>
      <Dialog open={accessOpen} onOpenChange={setAccessOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{login === "none" ? `Give ${name} login access?` : `Reset access for ${name}?`}</DialogTitle>
            <DialogDescription>
              {login === "none"
                ? "Their email becomes their sign-in ID. You get a one-time link to send them on WhatsApp."
                : "You get a new one-time link to set a password. Earlier links stop working; their current password works until they set a new one."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button variant="transparent" />}>Cancel</DialogClose>
            <Button disabled={pending} onClick={runAccess}>
              {accessLabel}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={statusOpen} onOpenChange={setStatusOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{active ? `Deactivate ${name}?` : `Activate ${name}?`}</DialogTitle>
            <DialogDescription>
              {active
                ? "They can't sign in to this garage and drop out of assignment lists. Their job history stays on record."
                : "They can sign in again (if they have a login) and count toward your plan's staff limit."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button variant="transparent" />}>Cancel</DialogClose>
            <Button variant={active ? "danger" : "primary"} disabled={pending} onClick={runStatus}>
              {active ? "Deactivate Staff" : "Activate Staff"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <LoginLinkDialog name={name} link={link} onClose={() => setLink(null)} />
    </>
  );
}
