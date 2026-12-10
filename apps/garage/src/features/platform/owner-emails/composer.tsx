"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { AtSign, BadgeCheck, BadgeIndianRupee, Building2, CheckSquare, KeyRound, ListFilter, Megaphone, Search, Send, TicketPercent, type LucideIcon } from "lucide-react";
import { FormField } from "@/components/forms/form-field";
import { DatePickerInput } from "@/components/forms/fields";
import { RadioCard } from "@/components/carvolf/radio-card";
import { Button } from "@bms-carvolf/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@bms-carvolf/ui/card";
import { Checkbox } from "@bms-carvolf/ui/checkbox";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@bms-carvolf/ui/dialog";
import { Input } from "@bms-carvolf/ui/input";
import { Presence } from "@bms-carvolf/ui/presence";
import { Textarea } from "@bms-carvolf/ui/textarea";
import { garageStatus } from "@bms-carvolf/core/config/status";
import { GARAGE_STATUSES } from "@bms-carvolf/core/features/platform/garages/schemas";
import { countOwnerRecipients, previewOwnerEmail, sendOwnerEmail } from "@bms-carvolf/core/features/platform/owner-emails/actions";
import { PRESETS } from "@bms-carvolf/core/features/platform/owner-emails/defaults";
import { EmailAddressInput } from "./email-address-input";
import { SignatureBox, type SavedSignature } from "./signature-box";
import { AttachmentsBox } from "./attachments-box";
import type { Attachment } from "@bms-carvolf/core/features/platform/owner-emails/attachments";
import { MAX_TYPED_EMAILS, OWNER_EMAIL_KIND_LABELS, peopleLabel, type OwnerEmailInput, type OwnerEmailKindKey } from "@bms-carvolf/core/features/platform/owner-emails/schemas";

type Garage = { id: string; name: string; code: string; status: string };
type Plan = { id: string; name: string };
type AudienceType = "all" | "status" | "plan" | "garages" | "emails";

/** Kinds that need a garage: offers carry its unsubscribe link, reset links its account. */
const TYPED_BLOCKED: string[] = ["offer", "password_reset"];

/** The promise, or a rejection if it hasn't settled within `ms`. */
function within<T>(promise: Promise<T>, ms = 4000): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("timed out")), ms);
    promise.then(
      (v) => (clearTimeout(t), resolve(v)),
      (e) => (clearTimeout(t), reject(e)),
    );
  });
}

const KIND_HINTS: Record<OwnerEmailKindKey, { description: string; icon: LucideIcon }> = {
  update: { description: "News and new features", icon: Megaphone },
  approval: { description: "A garage is approved", icon: BadgeCheck },
  offer: { description: "A discount, with a code", icon: TicketPercent },
  password_reset: { description: "One-time link per Garage Admin", icon: KeyRound },
};
/** Short names for the Type chips; the full name stays in the Sent list. */
const KIND_SHORT: Record<OwnerEmailKindKey, string> = { update: "Update", approval: "Approval Notice", offer: "Offer", password_reset: "Password Reset" };
const KIND_OPTIONS = (Object.keys(OWNER_EMAIL_KIND_LABELS) as OwnerEmailKindKey[]).map((k) => ({ value: k, label: KIND_SHORT[k], ...KIND_HINTS[k] }));

/** One numbered part of the form, divided from the next by a hairline. */
function Section({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={`email-step-${n}`} className="flex flex-col gap-4 border-b border-border px-6 py-5 last:border-0">
      <h2 id={`email-step-${n}`} className="flex items-center gap-2 text-sm font-semibold">
        <span className="flex size-6 items-center justify-center rounded-md border border-border text-xs tabular-nums text-muted-foreground">{n}</span>
        {title}
      </h2>
      {children}
    </section>
  );
}
const AUDIENCE_OPTIONS = [
  { value: "all", label: "All Garages", description: "Garage Admins of every garage", icon: Building2 },
  { value: "status", label: "By Status", description: "Active, trial, pending…", icon: ListFilter },
  { value: "plan", label: "By Plan", description: "Garages on chosen plans", icon: BadgeIndianRupee },
  { value: "garages", label: "Pick Garages", description: "Search and tick garages", icon: CheckSquare },
  { value: "emails", label: "Email Addresses", description: "Type any address", icon: AtSign },
];

export function OwnerEmailComposer({
  garages,
  plans,
  appUrl,
  signatures,
  blob,
  initial,
}: {
  garages: Garage[];
  plans: Plan[];
  appUrl: string;
  signatures: SavedSignature[];
  /** Files upload straight to Vercel Blob when it's on (else through the app, locally). */
  blob: boolean;
  /** Count and preview for the form as it opens, worked out on the server with the page. */
  initial: { count: { people: number; garages: number } | null; preview: { subject: string; html: string } | null };
}) {
  const router = useRouter();
  const [kind, setKind] = useState<OwnerEmailKindKey>("update");
  const [audienceType, setAudienceType] = useState<AudienceType>("all");
  const [statuses, setStatuses] = useState<string[]>(["active", "trial"]);
  const [planIds, setPlanIds] = useState<string[]>([]);
  const [garageIds, setGarageIds] = useState<string[]>([]);
  const [emails, setEmails] = useState<string[]>([]);
  const [q, setQ] = useState("");
  const [subject, setSubject] = useState(PRESETS.update!.subject);
  const [heading, setHeading] = useState(PRESETS.update!.heading);
  const [message, setMessage] = useState(PRESETS.update!.message);
  const [ctaLabel, setCtaLabel] = useState(PRESETS.update!.ctaLabel ?? "");
  const [ctaUrl, setCtaUrl] = useState(appUrl);
  const [offerCode, setOfferCode] = useState("");
  const [validTill, setValidTill] = useState("");
  const [sigs, setSigs] = useState(signatures);
  const [sigId, setSigId] = useState<string | null>(signatures[0]?.id ?? null);
  const [useSignature, setUseSignature] = useState(signatures.length > 0);
  const [signatureText, setSignatureText] = useState(signatures[0]?.text ?? "");
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [count, setCount] = useState<{ people: number; garages: number } | null>(initial.count);
  const [preview, setPreview] = useState<{ subject: string; html: string } | null>(initial.preview);
  // The opening count and preview come with the page; ask again only once the form changes.
  const opened = useRef(true);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [confirm, setConfirm] = useState(false);
  const [sending, startSend] = useTransition();

  const reset = kind === "password_reset";
  const input: OwnerEmailInput = useMemo(
    () => ({
      kind,
      audience: { type: audienceType, statuses: statuses as never, planIds, garageIds, emails },
      subject,
      heading,
      message,
      ctaLabel,
      ctaUrl,
      offerCode: kind === "offer" ? offerCode : "",
      validTill: kind === "offer" ? validTill : "",
      signature: useSignature,
      signatureId: useSignature ? (sigId ?? "") : "",
      signatureText: useSignature ? signatureText : "",
      attachments: kind === "password_reset" ? [] : attachments,
    }),
    [kind, audienceType, statuses, planIds, garageIds, emails, subject, heading, message, ctaLabel, ctaUrl, offerCode, validTill, useSignature, sigId, signatureText, attachments],
  );

  // Recipient count and preview follow the form, a moment after typing stops. Each loads on its
  // own. A call cancelled while the page is still loading never settles, so one that hasn't
  // answered in 4 seconds is tried again, up to 3 times; the page never sits on "Counting…".
  useEffect(() => {
    if (opened.current && initial.count && initial.preview) {
      opened.current = false;
      return;
    }
    opened.current = false;
    let stale = false;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const load = (attempt: number) =>
      timers.push(
        setTimeout(
          async () => {
            const [c, p] = await Promise.allSettled([within(countOwnerRecipients({ kind, audience: input.audience })), within(previewOwnerEmail(input))]);
            if (stale) return;
            if (c.status === "fulfilled" && c.value.ok) setCount(c.value.data);
            if (p.status === "fulfilled") {
              if (p.value.ok) {
                setPreview(p.value.data);
                setPreviewError(null);
              } else setPreviewError(p.value.message);
            }
            if ((c.status === "rejected" || p.status === "rejected") && attempt < 3) load(attempt + 1);
          },
          attempt === 0 ? 500 : 1000,
        ),
      );
    load(0);
    return () => {
      stale = true;
      timers.forEach(clearTimeout);
    };
    // sigs: a new image changes the preview though the form didn't change.
  }, [input, kind, sigs, initial]);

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

  function chooseAudience(next: AudienceType) {
    setAudienceType(next);
    setErrors({});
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

  const typed = audienceType === "emails";
  const who = count ? `${peopleLabel(count.people, typed)}${typed ? "" : ` in ${count.garages} garage${count.garages === 1 ? "" : "s"}`}` : "Counting…";

  return (
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <Card className="gap-0 py-0">
        <form
          method="post"
          noValidate
          className="flex flex-col"
          onSubmit={(e) => {
            e.preventDefault();
            setConfirm(true);
          }}
        >
          <Section n={1} title="Type">
            <RadioCard
              aria-label="Type"
              size="small"
              value={kind}
              onChange={(v) => chooseKind(v as OwnerEmailKindKey)}
              className="grid grid-cols-2 gap-2 sm:grid-cols-3"
              options={KIND_OPTIONS.map((o) => ({ ...o, disabled: typed && TYPED_BLOCKED.includes(o.value) }))}
            />
            {typed && <p className="text-sm text-muted-foreground">Offers and reset links go to garages only.</p>}
          </Section>

          <Section n={2} title="Send To">
            <RadioCard
              aria-label="Send To"
              size="small"
              value={audienceType}
              onChange={(v) => chooseAudience(v as AudienceType)}
              className="grid grid-cols-2 gap-2 sm:grid-cols-3"
              options={AUDIENCE_OPTIONS.map((o) => ({ ...o, disabled: reset && o.value !== "garages" }))}
            />
            {err("audience.type") && <p className="text-sm text-destructive">{err("audience.type")}</p>}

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
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative min-w-48 flex-1">
                    <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                    <Input type="search" aria-label="Search garages" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search garage or code" className="pl-9" />
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    className="h-10 w-32 shrink-0"
                    disabled={shownGarages.length === 0 || shownGarages.every((g) => garageIds.includes(g.id))}
                    onClick={() => setGarageIds([...new Set([...garageIds, ...shownGarages.map((g) => g.id)])])}
                  >
                    {q.trim() ? `Select All ${shownGarages.length}` : "Select All"}
                  </Button>
                  <Button type="button" variant="ghost" className="h-10 w-20 shrink-0" disabled={garageIds.length === 0} onClick={() => setGarageIds([])}>
                    Clear
                  </Button>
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
            {typed && (
              <FormField label="Email Addresses" required help={`Press Enter or a comma after each one, or paste a list. Up to ${MAX_TYPED_EMAILS}.`}>
                {(p) => <EmailAddressInput {...p} value={emails} onChange={setEmails} error={err("audience.emails")} />}
              </FormField>
            )}

            <p className="text-sm text-muted-foreground" role="status">
              {count ? `Goes to ${who}${kind === "offer" ? ", not counting garages that unsubscribed from offers." : "."}` : "Counting who it goes to…"}
            </p>
          </Section>

          <Section n={3} title="Message">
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
                <div role="group" aria-labelledby="email-attachments" className="flex flex-col gap-2">
                  <p id="email-attachments" className="text-sm font-medium">
                    Attachments
                  </p>
                  <AttachmentsBox value={attachments} onChange={setAttachments} blob={blob} error={err("attachments")} />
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
          </Section>

          {!reset && (
            <Section n={4} title="Signature">
              <label className="flex items-center gap-2 text-sm">
                <Checkbox checked={useSignature} onCheckedChange={(v) => setUseSignature(Boolean(v))} />
                Add my signature under the message
              </label>
              {useSignature && (
                <SignatureBox
                  list={sigs}
                  onList={setSigs}
                  selectedId={sigId}
                  onSelect={(id, text) => {
                    setSigId(id);
                    setSignatureText(text);
                  }}
                  text={signatureText}
                  onText={setSignatureText}
                  error={err("signatureText")}
                />
              )}
            </Section>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-6 py-4">
            <p className="text-sm text-muted-foreground">{count?.people ? `Ready for ${who}.` : typed ? "Add an address to send." : "No one to send to yet."}</p>
            <Button type="submit" disabled={sending || !count?.people}>
              <Send />
              {reset ? "Send Reset Links" : "Send Email"}
            </Button>
          </div>
        </form>
      </Card>

      <Card className="gap-0 py-0 xl:sticky xl:top-4">
        <CardHeader className="py-4">
          <CardTitle>Preview</CardTitle>
          <CardDescription>{preview ? `Subject: ${preview.subject}` : previewError ?? "Fill the email in to see it."}</CardDescription>
          {!reset && attachments.length > 0 && (
            <p className="text-sm text-muted-foreground">
              Attached: {attachments.map((a) => a.name).join(", ")}
            </p>
          )}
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
                  It goes to {who}. Sent emails can&apos;t be taken back.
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
