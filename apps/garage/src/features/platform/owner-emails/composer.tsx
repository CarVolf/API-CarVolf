"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Search, Send } from "lucide-react";
import { FormField } from "@/components/forms/form-field";
import { DatePickerInput, SelectInput } from "@/components/forms/fields";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Presence } from "@/components/ui/presence";
import { Textarea } from "@/components/ui/textarea";
import { garageStatus } from "@/config/status";
import { GARAGE_STATUSES } from "@/features/platform/garages/schemas";
import { countOwnerRecipients, previewOwnerEmail, sendOwnerEmail } from "./actions";
import { OWNER_EMAIL_KIND_LABELS, type OwnerEmailInput, type OwnerEmailKindKey } from "./schemas";

type Garage = { id: string; name: string; code: string; status: string };
type Plan = { id: string; name: string };
type AudienceType = "all" | "status" | "plan" | "garages";

/** Starting text per kind, filled in only while the fields are still empty. */
const PRESETS: Partial<Record<OwnerEmailKindKey, { subject: string; heading: string; message: string; ctaLabel?: string }>> = {
  update: {
    subject: "What's new in CarVolf Garage",
    heading: "What's new this month",
    message: "We've added a few things to make your day at the counter faster.\n\nOpen CarVolf Garage to see them.",
    ctaLabel: "Open CarVolf Garage",
  },
  approval: {
    subject: "Your garage is approved on CarVolf Garage",
    heading: "Your garage is approved",
    message: "Your garage is now live on CarVolf Garage. You can create job cards, estimates and invoices.",
    ctaLabel: "Sign In",
  },
  offer: {
    subject: "20% off CarVolf Professional this month",
    heading: "20% off CarVolf Professional",
    message: "Move to the Professional plan this month and save 20% on your first year.\n\nUse the code below when you upgrade, or reply to this email and we'll set it up for you.",
    ctaLabel: "See Plans",
  },
};

const KIND_OPTIONS = (Object.keys(OWNER_EMAIL_KIND_LABELS) as OwnerEmailKindKey[]).map((k) => ({ value: k, label: OWNER_EMAIL_KIND_LABELS[k] }));
const AUDIENCE_OPTIONS = [
  { value: "all", label: "All garages" },
  { value: "status", label: "Garages by status" },
  { value: "plan", label: "Garages on a plan" },
  { value: "garages", label: "Garages I pick" },
];

export function OwnerEmailComposer({ garages, plans, appUrl }: { garages: Garage[]; plans: Plan[]; appUrl: string }) {
  const router = useRouter();
  const [kind, setKind] = useState<OwnerEmailKindKey>("update");
  const [audienceType, setAudienceType] = useState<AudienceType>("all");
  const [statuses, setStatuses] = useState<string[]>(["active", "trial"]);
  const [planIds, setPlanIds] = useState<string[]>([]);
  const [garageIds, setGarageIds] = useState<string[]>([]);
  const [q, setQ] = useState("");
  const [subject, setSubject] = useState(PRESETS.update!.subject);
  const [heading, setHeading] = useState(PRESETS.update!.heading);
  const [message, setMessage] = useState(PRESETS.update!.message);
  const [ctaLabel, setCtaLabel] = useState(PRESETS.update!.ctaLabel ?? "");
  const [ctaUrl, setCtaUrl] = useState(appUrl);
  const [offerCode, setOfferCode] = useState("");
  const [validTill, setValidTill] = useState("");
  const [count, setCount] = useState<{ people: number; garages: number } | null>(null);
  const [preview, setPreview] = useState<{ subject: string; html: string } | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [confirm, setConfirm] = useState(false);
  const [sending, startSend] = useTransition();

  const reset = kind === "password_reset";
  const input: OwnerEmailInput = useMemo(
    () => ({
      kind,
      audience: { type: audienceType, statuses: statuses as never, planIds, garageIds },
      subject,
      heading,
      message,
      ctaLabel,
      ctaUrl,
      offerCode: kind === "offer" ? offerCode : "",
      validTill: kind === "offer" ? validTill : "",
    }),
    [kind, audienceType, statuses, planIds, garageIds, subject, heading, message, ctaLabel, ctaUrl, offerCode, validTill],
  );

  // Recipient count and preview follow the form, a moment after typing stops.
  useEffect(() => {
    const t = setTimeout(async () => {
      const [c, p] = await Promise.all([countOwnerRecipients({ kind, audience: input.audience }), previewOwnerEmail(input)]);
      if (c.ok) setCount(c.data);
      if (p.ok) {
        setPreview(p.data);
        setPreviewError(null);
      } else setPreviewError(p.message);
    }, 500);
    return () => clearTimeout(t);
  }, [input, kind]);

  function chooseKind(next: OwnerEmailKindKey) {
    setKind(next);
    setErrors({});
    if (next === "password_reset") setAudienceType("garages");
    const preset = PRESETS[next];
    if (preset) {
      setSubject(preset.subject);
      setHeading(preset.heading);
      setMessage(preset.message);
      setCtaLabel(preset.ctaLabel ?? "");
    }
  }

  function send() {
    startSend(async () => {
      const r = await sendOwnerEmail(input);
      setConfirm(false);
      if (!r.ok) {
        setErrors(r.fieldErrors ?? {});
        toast.error(r.message);
        return;
      }
      toast.success(r.message);
      router.refresh();
    });
  }

  const shownGarages = garages.filter((g) => !q.trim() || `${g.name} ${g.code}`.toLowerCase().includes(q.trim().toLowerCase()));
  const toggle = (list: string[], set: (v: string[]) => void, id: string, on: boolean) => set(on ? [...list, id] : list.filter((x) => x !== id));
  const err = (k: string) => errors[k]?.[0];

  return (
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <Card>
        <CardHeader>
          <CardTitle>Write an Email</CardTitle>
          <CardDescription>Goes to the Garage Admins of the garages you choose, from CarVolf.</CardDescription>
        </CardHeader>
        <CardContent>
          <form
            method="post"
            noValidate
            className="flex flex-col gap-5"
            onSubmit={(e) => {
              e.preventDefault();
              setConfirm(true);
            }}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Type" required>
                {(p) => <SelectInput {...p} value={kind} onChange={(v) => chooseKind(v as OwnerEmailKindKey)} options={KIND_OPTIONS} />}
              </FormField>
              <FormField label="Send To" required error={err("audience.type")}>
                {(p) => <SelectInput {...p} value={audienceType} onChange={(v) => setAudienceType(v as AudienceType)} options={reset ? AUDIENCE_OPTIONS.filter((o) => o.value === "garages") : AUDIENCE_OPTIONS} />}
              </FormField>
            </div>

            {audienceType === "status" && (
              <fieldset className="flex flex-col gap-2">
                <legend className="mb-1 text-sm font-medium">Statuses</legend>
                <div className="flex flex-wrap gap-x-5 gap-y-2">
                  {GARAGE_STATUSES.map((s) => (
                    <label key={s} className="flex items-center gap-2 text-sm">
                      <Checkbox checked={statuses.includes(s)} onCheckedChange={(v) => toggle(statuses, setStatuses, s, Boolean(v))} />
                      {garageStatus[s].label}
                    </label>
                  ))}
                </div>
                {err("audience.statuses") && <p className="text-sm text-destructive">{err("audience.statuses")}</p>}
              </fieldset>
            )}
            {audienceType === "plan" && (
              <fieldset className="flex flex-col gap-2">
                <legend className="mb-1 text-sm font-medium">Plans</legend>
                <div className="flex flex-wrap gap-x-5 gap-y-2">
                  {plans.map((p) => (
                    <label key={p.id} className="flex items-center gap-2 text-sm">
                      <Checkbox checked={planIds.includes(p.id)} onCheckedChange={(v) => toggle(planIds, setPlanIds, p.id, Boolean(v))} />
                      {p.name}
                    </label>
                  ))}
                </div>
                {err("audience.planIds") && <p className="text-sm text-destructive">{err("audience.planIds")}</p>}
              </fieldset>
            )}
            {audienceType === "garages" && (
              <fieldset className="flex flex-col gap-2">
                <legend className="mb-1 text-sm font-medium">Garages {garageIds.length ? `(${garageIds.length} chosen)` : ""}</legend>
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                  <Input type="search" aria-label="Search garages" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search garage or code" className="pl-9" />
                </div>
                <div className="max-h-56 overflow-y-auto rounded-md border border-border">
                  {shownGarages.map((g) => (
                    <label key={g.id} className="flex items-center gap-3 border-b border-border px-3 py-2 text-sm last:border-0 hover:bg-accent">
                      <Checkbox checked={garageIds.includes(g.id)} onCheckedChange={(v) => toggle(garageIds, setGarageIds, g.id, Boolean(v))} />
                      <span className="min-w-0 flex-1 truncate">{g.name}</span>
                      <span className="font-mono text-xs text-muted-foreground">{g.code}</span>
                    </label>
                  ))}
                  {shownGarages.length === 0 && <p className="px-3 py-4 text-center text-sm text-muted-foreground">No garages match.</p>}
                </div>
                {err("audience.garageIds") && <p className="text-sm text-destructive">{err("audience.garageIds")}</p>}
              </fieldset>
            )}

            <p className="text-sm text-muted-foreground" role="status">
              {count ? `${count.people} Garage Admin${count.people === 1 ? "" : "s"} in ${count.garages} garage${count.garages === 1 ? "" : "s"}` : "Counting…"}
              {kind === "offer" ? ", not counting garages that unsubscribed from offers." : "."}
            </p>

            {reset ? (
              <p className="rounded-md bg-background p-3 text-sm text-muted-foreground">
                Each Garage Admin gets their own one-time link to choose a new password. It expires in 72 hours, and earlier links stop working. Their current password works until they use it.
              </p>
            ) : (
              <>
                <FormField label="Subject" required error={err("subject")}>
                  {(p) => <Input {...p} value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={150} />}
                </FormField>
                <FormField label="Heading" required error={err("heading")}>
                  {(p) => <Input {...p} value={heading} onChange={(e) => setHeading(e.target.value)} maxLength={120} />}
                </FormField>
                <FormField label="Message" required error={err("message")} help="A blank line starts a new paragraph.">
                  {(p) => <Textarea {...p} value={message} onChange={(e) => setMessage(e.target.value)} rows={6} maxLength={5000} />}
                </FormField>
                <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
                  <FormField label="Button Text" error={err("ctaLabel")} help="Optional.">
                    {(p) => <Input {...p} value={ctaLabel} onChange={(e) => setCtaLabel(e.target.value)} maxLength={40} />}
                  </FormField>
                  <FormField label="Button Link" error={err("ctaUrl")}>
                    {(p) => <Input {...p} value={ctaUrl} onChange={(e) => setCtaUrl(e.target.value)} placeholder="https://garage.carvolf.com" />}
                  </FormField>
                </div>
                {kind === "offer" && (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <FormField label="Offer Code" error={err("offerCode")} help="Optional. Shown large in the email.">
                      {(p) => <Input {...p} value={offerCode} onChange={(e) => setOfferCode(e.target.value.toUpperCase())} maxLength={40} className="font-mono" placeholder="PRO20" />}
                    </FormField>
                    <FormField label="Valid Till" error={err("validTill")}>
                      {(p) => <DatePickerInput {...p} value={validTill} onChange={setValidTill} fromYear={new Date().getFullYear()} />}
                    </FormField>
                  </div>
                )}
              </>
            )}

            <div className="flex justify-end">
              <Button type="submit" disabled={sending || !count?.people}>
                <Send />
                {reset ? "Send Reset Links" : "Send Email"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card className="gap-0 py-0">
        <CardHeader className="py-4">
          <CardTitle>Preview</CardTitle>
          <CardDescription>{preview ? `Subject: ${preview.subject}` : previewError ?? "Fill the email in to see it."}</CardDescription>
        </CardHeader>
        {preview && (
          <CardContent className="border-t border-border p-0">
            {/* Same origin so the app's image policy lets the logo load; scripts stay blocked. */}
            <iframe title="Email preview" srcDoc={preview.html} sandbox="allow-same-origin" className="h-[720px] w-full bg-white" />
          </CardContent>
        )}
      </Card>

      <Presence open={confirm}>
        {(o) => (
          <Dialog open={o} onOpenChange={(v) => !v && setConfirm(false)}>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>{reset ? "Send reset links?" : `Send "${subject}"?`}</DialogTitle>
                <DialogDescription>
                  It goes to {count?.people ?? 0} Garage Admin{count?.people === 1 ? "" : "s"} in {count?.garages ?? 0} garage{count?.garages === 1 ? "" : "s"}. Sent emails can&apos;t be taken back.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <DialogClose asChild>
                  <Button variant="ghost">Cancel</Button>
                </DialogClose>
                <Button disabled={sending} onClick={send}>
                  {sending ? "Sending…" : "Send Now"}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        )}
      </Presence>
    </div>
  );
}
