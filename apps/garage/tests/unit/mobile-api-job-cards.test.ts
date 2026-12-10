import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Access } from "@bms-carvolf/authorization/access";

/*
 * Mobile API job card routes (docs/architecture/mobile-api-v1.md, section 6). The real routes and
 * apiRoute run; the session, rate limit and the job card queries and actions are faked. The
 * workflow itself is covered by tests/integration/job-sheets.test.ts.
 */
const state = vi.hoisted(() => ({ access: null as null | Access }));

vi.mock("@bms-carvolf/core/env", () => ({ mobileApiEnabled: () => true }));
vi.mock("@bms-carvolf/core/server/rate-limit", () => ({ limitByUser: async () => ({ allowed: true }), RATE_LIMITS: { mobileApiUser: {} } }));
vi.mock("@bms-carvolf/core/server/auth/session", () => {
  class ForbiddenError extends Error {}
  const ctx = () => ({
    user: { id: "u1", name: "Imran Shaikh", email: "imran@example.test" },
    garage: { id: "g1", name: "Pune Motors", code: "PM", status: "active" },
    staff: { id: "s1", name: "Imran Shaikh", roleKey: "technician", roleName: "Technician" },
    branch: { id: "b1", name: "Baner", code: "BN" },
    branches: [],
    memberships: [],
    access: state.access,
  });
  return {
    ForbiddenError,
    getContext: async () => ctx(),
    assertCan: async (module: string, right: string) => {
      if (!(state.access?.permissions as Record<string, readonly string[]> | undefined)?.[module]?.includes(right)) throw new ForbiddenError("You don't have permission to do that.");
      return ctx();
    },
  };
});
const queries = vi.hoisted(() => ({ listJobSheets: vi.fn(), getJobSheet: vi.fn() }));
vi.mock("@bms-carvolf/core/features/job-sheets/queries", () => queries);
const actions = vi.hoisted(() => ({ startWork: vi.fn(), pauseWork: vi.fn(), resumeWork: vi.fn(), markWorkComplete: vi.fn(), updateTask: vi.fn() }));
vi.mock("@bms-carvolf/core/features/job-sheets/actions", () => actions);

const technician: Access = { modules: ["job_sheets"], permissions: { job_sheets: ["view", "edit"] } };
const viewer: Access = { modules: ["job_sheets"], permissions: { job_sheets: ["view"] } };
const WO = "0190a3f0-0000-7000-8000-000000000001";
const TASK = "0190a3f0-0000-7000-8000-000000000002";
const bearer = { authorization: "Bearer t.s" };
const route = <P>(params: P) => ({ params: Promise.resolve(params) });

function sheet(status: string, isLocked = false) {
  return {
    wo: { id: WO, number: "CVG001_0214", status, isLocked, instructions: null, startedAt: null, expectedDeliveryAt: new Date("2027-01-02T10:00:00Z"), completedAt: null, estimatedTotal: 1245000 },
    engineer: "Imran Shaikh",
    bayName: "Bay 2",
    job: {
      id: "j1",
      jobNumber: "CVG001_J0214",
      complaint: "Brake noise",
      odometerIn: 45210,
      fuelIn: "half",
      checkedInAt: new Date("2027-01-01T04:30:00Z"),
      advisor: { id: "a1", name: "Neha Joshi" },
      customer: { id: "c1", name: "Priya Kulkarni", phone: "+919822012345", gstin: "27ABCDE1234F1Z5", email: "priya@example.test" },
      vehicle: { id: "v1", registrationNo: "MH 12 AB 3456", make: "Maruti", model: "Swift", variant: "VXi", fuelType: "petrol", vin: "MA3XXXX", colour: "White", year: 2021 },
    },
    tasks: [{ id: TASK, title: "Replace · Front brake pads", action: "replace", status: "pending", estimatedMinutes: 45, completedAt: null, sortOrder: 0 }],
    lines: [{ id: "l1", kind: "part", description: "Brake pads — front", partNumber: "BP-SW-1", quantity: "1", unit: "nos", availability: "reserved", unitPrice: 145000, total: 171100 }],
    inspectionPoints: [],
  };
}

beforeEach(() => {
  state.access = technician;
  vi.clearAllMocks();
});

describe("GET /api/v1/job-cards", () => {
  it("lists the person's own open job cards when asked for assigned=me", async () => {
    queries.listJobSheets.mockResolvedValue({ rows: [], total: 0, tabCounts: { in_progress: 0, awaiting_parts: 0, awaiting_qc: 0, all: 0 } });
    const { GET } = await import("@/app/api/v1/job-cards/route");
    const res = await GET(new Request("http://x/api/v1/job-cards?tab=in_progress&assigned=me&size=10&page=2", { headers: bearer }), route({}));
    expect(res.status).toBe(200);
    expect(queries.listJobSheets.mock.calls[0]![0]).toMatchObject({ page: 2, size: 10 });
    expect(queries.listJobSheets.mock.calls[0]![1]).toEqual({ tab: "in_progress", engineer: "me" });
    expect((await res.json()).data).toMatchObject({ total: 0, page: 2, size: 10 });
  });

  it("falls back to the All tab for an unknown tab", async () => {
    queries.listJobSheets.mockResolvedValue({ rows: [], total: 0, tabCounts: {} });
    const { GET } = await import("@/app/api/v1/job-cards/route");
    await GET(new Request("http://x/api/v1/job-cards?tab=everything", { headers: bearer }), route({}));
    expect(queries.listJobSheets.mock.calls[0]![1]).toEqual({ tab: "all", engineer: undefined });
  });

  it("refuses a person without the Job Cards module with 403", async () => {
    state.access = { modules: [], permissions: {} };
    const { GET } = await import("@/app/api/v1/job-cards/route");
    const res = await GET(new Request("http://x/api/v1/job-cards", { headers: bearer }), route({}));
    expect(res.status).toBe(403);
    expect(queries.listJobSheets).not.toHaveBeenCalled();
  });
});

describe("GET /api/v1/job-cards/{id}", () => {
  it("returns the workshop view without prices or customer details beyond name and phone", async () => {
    queries.getJobSheet.mockResolvedValue(sheet("in_progress"));
    const { GET } = await import("@/app/api/v1/job-cards/[id]/route");
    const res = await GET(new Request(`http://x/api/v1/job-cards/${WO}`, { headers: bearer }), route({ id: WO }));
    expect(res.status).toBe(200);
    const { data } = await res.json();
    expect(data).toMatchObject({ number: "CVG001_0214", customer: { name: "Priya Kulkarni", phone: "+919822012345" }, vehicle: { registrationNo: "MH 12 AB 3456" } });
    expect(data.actions).toEqual({ start: false, pause: true, resume: false, complete: true, updateTasks: true });
    const body = JSON.stringify(data);
    for (const hidden of ["estimatedTotal", "unitPrice", "1245000", "171100", "27ABCDE1234F1Z5", "priya@example.test", "MA3XXXX"]) expect(body).not.toContain(hidden);
  });

  it("offers no workflow buttons to a person who can only view", async () => {
    state.access = viewer;
    queries.getJobSheet.mockResolvedValue(sheet("received"));
    const { GET } = await import("@/app/api/v1/job-cards/[id]/route");
    const { data } = await (await GET(new Request(`http://x/api/v1/job-cards/${WO}`, { headers: bearer }), route({ id: WO }))).json();
    expect(data.actions).toEqual({ start: false, pause: false, resume: false, complete: false, updateTasks: false });
  });

  it("answers 404 for a malformed id or a sheet the person can't see", async () => {
    const { GET } = await import("@/app/api/v1/job-cards/[id]/route");
    expect((await GET(new Request("http://x/api/v1/job-cards/abc", { headers: bearer }), route({ id: "abc" }))).status).toBe(404);
    expect(queries.getJobSheet).not.toHaveBeenCalled();
    queries.getJobSheet.mockResolvedValue(null);
    expect((await GET(new Request(`http://x/api/v1/job-cards/${WO}`, { headers: bearer }), route({ id: WO }))).status).toBe(404);
  });
});

describe("job card workflow steps", () => {
  const steps = {
    start: () => import("@/app/api/v1/job-cards/[id]/start/route"),
    pause: () => import("@/app/api/v1/job-cards/[id]/pause/route"),
    resume: () => import("@/app/api/v1/job-cards/[id]/resume/route"),
    complete: () => import("@/app/api/v1/job-cards/[id]/complete/route"),
  };
  it.each([
    ["start", "startWork"],
    ["pause", "pauseWork"],
    ["resume", "resumeWork"],
    ["complete", "markWorkComplete"],
  ] as const)("POST %s calls %s and passes its message on", async (step, action) => {
    actions[action].mockResolvedValue({ ok: true, data: undefined, message: "Done." });
    const { POST } = await steps[step]();
    const res = await POST(new Request(`http://x/api/v1/job-cards/${WO}/${step}`, { method: "POST", headers: bearer }), route({ id: WO }));
    expect(res.status).toBe(200);
    expect(actions[action]).toHaveBeenCalledWith(WO);
    expect(await res.json()).toEqual({ data: null, message: "Done." });
  });

  it("turns a refused step into 409 with the workflow's reason", async () => {
    actions.startWork.mockResolvedValue({ ok: false, message: "CVG001_0214 is already in progress." });
    const { POST } = await import("@/app/api/v1/job-cards/[id]/start/route");
    const res = await POST(new Request(`http://x/api/v1/job-cards/${WO}/start`, { method: "POST", headers: bearer }), route({ id: WO }));
    expect(res.status).toBe(409);
    expect((await res.json()).error).toEqual({ code: "rejected", message: "CVG001_0214 is already in progress." });
  });

  it("refuses a view-only person with 403 before the action runs", async () => {
    state.access = viewer;
    const { POST } = await import("@/app/api/v1/job-cards/[id]/complete/route");
    const res = await POST(new Request(`http://x/api/v1/job-cards/${WO}/complete`, { method: "POST", headers: bearer }), route({ id: WO }));
    expect(res.status).toBe(403);
    expect(actions.markWorkComplete).not.toHaveBeenCalled();
  });

  it("rejects a request that has no bearer token", async () => {
    const { POST } = await import("@/app/api/v1/job-cards/[id]/start/route");
    const res = await POST(new Request(`http://x/api/v1/job-cards/${WO}/start`, { method: "POST", headers: { cookie: "cvbms-local.session_token=x" } }), route({ id: WO }));
    expect(res.status).toBe(401);
    expect(actions.startWork).not.toHaveBeenCalled();
  });
});

describe("PATCH /api/v1/job-cards/{id}/tasks/{taskId}", () => {
  const patch = (body: unknown) => new Request(`http://x/api/v1/job-cards/${WO}/tasks/${TASK}`, { method: "PATCH", headers: { ...bearer, "content-type": "application/json" }, body: JSON.stringify(body) });

  it("sets the task status through updateTask", async () => {
    actions.updateTask.mockResolvedValue({ ok: true, data: undefined, message: "Replace · Front brake pads: done." });
    const { PATCH } = await import("@/app/api/v1/job-cards/[id]/tasks/[taskId]/route");
    const res = await PATCH(patch({ status: "done" }), route({ id: WO, taskId: TASK }));
    expect(res.status).toBe(200);
    expect(actions.updateTask).toHaveBeenCalledWith(WO, TASK, "done");
  });

  it("answers 422 for an unknown status and 404 for a malformed task id", async () => {
    const { PATCH } = await import("@/app/api/v1/job-cards/[id]/tasks/[taskId]/route");
    const bad = await PATCH(patch({ status: "finished" }), route({ id: WO, taskId: TASK }));
    expect(bad.status).toBe(422);
    expect((await bad.json()).error.fieldErrors.status).toEqual(["Choose a task status."]);
    expect((await PATCH(patch({ status: "done" }), route({ id: WO, taskId: "nope" }))).status).toBe(404);
    expect(actions.updateTask).not.toHaveBeenCalled();
  });
});
