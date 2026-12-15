import { actionCreatesTask, taskTitle } from "../../config/checklists";
import { fromMilli, toMilli } from "../../lib/quantity";

/*
 * What completing an inspection puts on the job card. Pure, so the checklist's live side
 * panel and the server's Complete Inspection agree on the same list.
 *
 *  - one task per item whose action creates work (not "No Action", not "Monitor");
 *  - one part line per part picked on a Replace item, at the part's selling price and tax
 *    rate, quantity 1 per item (the same part on two items becomes quantity 2).
 *
 * "Monitor" items make no task. A later phase turns them into work_order_recommendation
 * rows for the vehicle's next visit.
 */

export type PlanItem = { component: string; action: string | null; partId: string | null };
export type PlanPart = { id: string; name: string; partNumber: string; unit: string; sellingPrice: number; taxRate: number };

export type PlannedTask = { title: string; action: string; itemIndex: number };
export type PlannedPart = { partId: string; name: string; partNumber: string; unit: string; quantity: string; unitPrice: number; taxRate: number };

export function planJobSheet(items: PlanItem[], parts: Map<string, PlanPart>): { tasks: PlannedTask[]; parts: PlannedPart[] } {
  const tasks: PlannedTask[] = [];
  const byPart = new Map<string, PlannedPart>();
  items.forEach((item, itemIndex) => {
    if (!actionCreatesTask(item.action)) return;
    tasks.push({ title: taskTitle(item.action!, item.component), action: item.action!, itemIndex });
    if (item.action !== "replace" || !item.partId) return;
    const p = parts.get(item.partId);
    if (!p) return;
    const existing = byPart.get(p.id);
    if (existing) {
      existing.quantity = fromMilli(toMilli(existing.quantity) + toMilli("1"));
      return;
    }
    byPart.set(p.id, { partId: p.id, name: p.name, partNumber: p.partNumber, unit: p.unit, quantity: "1", unitPrice: p.sellingPrice, taxRate: p.taxRate });
  });
  return { tasks, parts: [...byPart.values()] };
}

/** "2 tasks · 1 part" */
export function planSummary(plan: { tasks: unknown[]; parts: unknown[] }): string {
  const t = plan.tasks.length;
  const p = plan.parts.length;
  return `${t} ${t === 1 ? "task" : "tasks"} · ${p} ${p === 1 ? "part" : "parts"}`;
}
