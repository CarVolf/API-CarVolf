"use client";

import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { useNextStep } from "@bms-carvolf/core/features/jobs/use-next-step";
import { Check, CheckCheck, X } from "lucide-react";
import { FormField } from "@/components/forms/form-field";
import { SelectInput } from "@/components/forms/fields";
import { Button } from "@bms-carvolf/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@bms-carvolf/ui/card";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@bms-carvolf/ui/dialog";
import { Input } from "@bms-carvolf/ui/input";
import { Textarea } from "@bms-carvolf/ui/textarea";
import type { QcSection } from "@bms-carvolf/core/config/checklists";
import { cn } from "@bms-carvolf/ui/utils";
import { submitQc } from "@bms-carvolf/core/features/qc/actions";

type Answer = { passed: boolean | null; remarks: string };
const key = (section: string, item: string) => `${section}::${item}`;

/** Pass/Fail per item with remarks, live score, Pass All, inspector; one submit. */
export function QcChecklist({
  woId,
  number,
  sections,
  inspectors,
  defaultInspectorId,
  canSubmit,
}: {
  woId: string;
  number: string;
  sections: QcSection[];
  inspectors: { value: string; label: string }[];
  defaultInspectorId: string;
  canSubmit: boolean;
}) {
  const goNext = useNextStep();
  const [pending, startTransition] = useTransition();
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [inspector, setInspector] = useState(
    inspectors.some((i) => i.value === defaultInspectorId)
      ? defaultInspectorId
      : "",
  );
  const [notes, setNotes] = useState("");
  const [confirm, setConfirm] = useState(false);

  const all = useMemo(
    () =>
      sections.flatMap((s) =>
        s.items.map((item) => ({ section: s.key, item })),
      ),
    [sections],
  );
  const answered = all.filter(
    (i) => answers[key(i.section, i.item)]?.passed != null,
  );
  const failed = all.filter(
    (i) => answers[key(i.section, i.item)]?.passed === false,
  );
  const passedCount = answered.length - failed.length;
  const score = all.length ? Math.round((passedCount / all.length) * 100) : 0;
  const complete = answered.length === all.length;

  const set = (section: string, item: string, patch: Partial<Answer>) =>
    setAnswers((a) => {
      const cur = a[key(section, item)] ?? { passed: null, remarks: "" };
      return { ...a, [key(section, item)]: { ...cur, ...patch } };
    });

  function passAll() {
    setAnswers((a) =>
      Object.fromEntries(
        all.map((i) => [
          key(i.section, i.item),
          { passed: true, remarks: a[key(i.section, i.item)]?.remarks ?? "" },
        ]),
      ),
    );
  }

  function submit() {
    startTransition(async () => {
      const r = await submitQc(woId, {
        inspectorStaffId: inspector,
        notes,
        items: all.map((i) => {
          const a = answers[key(i.section, i.item)]!;
          return {
            section: i.section,
            item: i.item,
            passed: a.passed === true,
            remarks: a.remarks,
          };
        }),
      });
      if (!r.ok) {
        toast.error(r.message);
        return;
      }
      toast.success(r.message);
      setConfirm(false);
      // Passed: on to Payments or Ready to Deliver; failed: back to the job card for rework.
      await goNext({ workOrderId: woId });
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardContent className="flex flex-wrap items-end gap-x-8 gap-y-4">
          <div>
            <p className="text-xs text-muted-foreground">Score</p>
            <p className="text-2xl font-semibold tabular-nums" aria-live="polite">
              {score}
              <span className="text-sm text-muted-foreground">/100</span>
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Checked</p>
            <p className="text-sm font-medium tabular-nums">
              {answered.length} of {all.length}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Failed</p>
            <p
              className={cn(
                "text-sm font-medium tabular-nums",
                failed.length > 0 && "text-destructive",
              )}
            >
              {failed.length}
            </p>
          </div>
          <div className="w-full sm:ml-auto sm:w-64">
            <FormField label="Inspector">
              {(p) => (
                <SelectInput
                  {...p}
                  value={inspector}
                  onChange={setInspector}
                  options={inspectors}
                  placeholder="Choose the inspector"
                  className="h-12"
                />
              )}
            </FormField>
          </div>
          {canSubmit && (
            <Button
              variant="outline"
              size="lg"
              onClick={passAll}
              disabled={pending}
            >
              <CheckCheck />
              Pass All
            </Button>
          )}
        </CardContent>
      </Card>

      {sections.map((s) => {
        const sectionFailed = s.items.filter(
          (item) => answers[key(s.key, item)]?.passed === false,
        ).length;
        return (
          <Card key={s.key} className="gap-0 py-0">
            <CardHeader className="py-4">
              <CardTitle>{s.label}</CardTitle>
              <CardAction className="text-sm text-muted-foreground">
                {sectionFailed > 0 ? (
                  <span className="text-destructive">
                    {sectionFailed} failed
                  </span>
                ) : (
                  `${s.items.length} items`
                )}
              </CardAction>
            </CardHeader>
            <ul>
              {s.items.map((item) => {
                const a = answers[key(s.key, item)];
                return (
                  <li
                    key={item}
                    className="flex flex-col gap-3 border-t border-border px-4 py-3 xl:flex-row xl:items-center"
                  >
                    <p className="text-sm font-medium xl:min-w-0 xl:flex-1">
                      {item}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <div
                        role="group"
                        aria-label={`${item} result`}
                        className="flex gap-2"
                      >
                        <Button
                          size="lg"
                          variant={a?.passed === true ? "default" : "outline"}
                          aria-pressed={a?.passed === true}
                          disabled={!canSubmit || pending}
                          onClick={() => set(s.key, item, { passed: true })}
                        >
                          <Check />
                          Pass
                        </Button>
                        <Button
                          size="lg"
                          variant={a?.passed === false ? "destructive" : "outline"}
                          aria-pressed={a?.passed === false}
                          disabled={!canSubmit || pending}
                          onClick={() => set(s.key, item, { passed: false })}
                        >
                          <X />
                          Fail
                        </Button>
                      </div>
                      <Input
                        aria-label={`Remarks, ${item}`}
                        value={a?.remarks ?? ""}
                        onChange={(e) =>
                          set(s.key, item, { remarks: e.target.value })
                        }
                        maxLength={300}
                        disabled={!canSubmit || pending}
                        placeholder={
                          a?.passed === false ? "What needs rework" : "Remarks"
                        }
                        className="h-12 min-w-48 flex-1 xl:w-64 xl:flex-none"
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          </Card>
        );
      })}

      {canSubmit && (
        <Card>
          <CardContent className="flex flex-col gap-4">
            <FormField label="Notes" help="Saved with this QC attempt.">
              {(p) => (
                <Textarea
                  {...p}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={3}
                  maxLength={1000}
                  className="rounded-lg border border-input bg-card px-3.5 py-2.5 text-sm focus-visible:bg-card"
                />
              )}
            </FormField>
            <div className="flex flex-wrap items-center justify-end gap-3">
              {!complete && (
                <p className="text-sm text-muted-foreground">
                  {all.length - answered.length} items left to check.
                </p>
              )}
              <Button
                size="lg"
                disabled={!complete || !inspector || pending}
                onClick={() => setConfirm(true)}
              >
                {failed.length ? "Fail QC and Send for Rework" : "Pass QC"}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <Dialog open={confirm} onOpenChange={setConfirm}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {failed.length
                ? `Fail QC on ${number}?`
                : `Pass QC on ${number}?`}
            </DialogTitle>
            <DialogDescription>
              {failed.length
                ? `The job card goes back to In Progress with ${failed.length} rework ${failed.length === 1 ? "item" : "items"} added to Requested Service: ${failed.map((f) => f.item).join(", ")}.`
                : "The job card is completed and locked, the vehicle is marked Ready for Delivery and a draft invoice is created."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild><Button variant="ghost">Back to Checklist</Button></DialogClose>
            <Button
              variant={failed.length ? "destructive" : "default"}
              disabled={pending}
              onClick={submit}
            >
              {pending ? "Saving…" : failed.length ? "Fail QC" : "Pass QC"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
