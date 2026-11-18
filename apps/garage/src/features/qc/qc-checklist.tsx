"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check, CheckCheck, X } from "lucide-react";
import { FormField } from "@/components/forms/form-field";
import { SelectInput } from "@/components/forms/fields";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { QcSection } from "@/config/checklists";
import { cn } from "@/lib/utils";
import { submitQc } from "./actions";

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
  const router = useRouter();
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
      router.push("/qc");
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardContent className="flex flex-wrap items-end gap-x-8 gap-y-4">
          <div>
            <p className="txt-compact-xsmall text-ui-fg-muted">Score</p>
            <p className="h1-core txt-numeric" aria-live="polite">
              {score}
              <span className="txt-compact-medium text-ui-fg-muted">/100</span>
            </p>
          </div>
          <div>
            <p className="txt-compact-xsmall text-ui-fg-muted">Checked</p>
            <p className="txt-compact-medium-plus txt-numeric">
              {answered.length} of {all.length}
            </p>
          </div>
          <div>
            <p className="txt-compact-xsmall text-ui-fg-muted">Failed</p>
            <p
              className={cn(
                "txt-compact-medium-plus txt-numeric",
                failed.length > 0 && "text-ui-fg-error",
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
              variant="secondary"
              size="large"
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
              <CardAction className="txt-compact-small text-ui-fg-muted">
                {sectionFailed > 0 ? (
                  <span className="text-ui-fg-error">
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
                    className="flex flex-col gap-3 hairline-t border-ui-border-base px-4 py-3 xl:flex-row xl:items-center"
                  >
                    <p className="txt-compact-medium-plus xl:min-w-0 xl:flex-1">
                      {item}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <div
                        role="group"
                        aria-label={`${item} result`}
                        className="flex gap-2"
                      >
                        <Button
                          size="large"
                          variant={a?.passed === true ? "primary" : "secondary"}
                          aria-pressed={a?.passed === true}
                          disabled={!canSubmit || pending}
                          onClick={() => set(s.key, item, { passed: true })}
                        >
                          <Check />
                          Pass
                        </Button>
                        <Button
                          size="large"
                          variant={a?.passed === false ? "danger" : "secondary"}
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
                  className="rounded-control hairline border-ui-border-field bg-ui-bg-field px-3.5 py-2.5 txt-compact-medium focus-visible:bg-ui-bg-base"
                />
              )}
            </FormField>
            <div className="flex flex-wrap items-center justify-end gap-3">
              {!complete && (
                <p className="txt-compact-small text-ui-fg-muted">
                  {all.length - answered.length} items left to check.
                </p>
              )}
              <Button
                size="large"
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
                ? `The job sheet goes back to In Progress with ${failed.length} rework ${failed.length === 1 ? "task" : "tasks"}: ${failed.map((f) => f.item).join(", ")}.`
                : "The job sheet is completed and locked, the vehicle is marked Ready for Delivery and a draft invoice is created."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button variant="transparent" />}>
              Back to Checklist
            </DialogClose>
            <Button
              variant={failed.length ? "danger" : "primary"}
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
