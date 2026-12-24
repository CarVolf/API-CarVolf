import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Access } from "@bms-carvolf/authorization/access";

/*
 * Mobile API Vehicles (docs/architecture/mobile-api-v1.md): GET /vehicles, POST /vehicles/search, and
 * GET and PATCH /vehicles/{id}. The real routes, apiRoute and the API views run; the session, rate limit and
 * the web's queries are faked.
 */
const state = vi.hoisted(() => ({ access: null as null | Access }));

vi.mock("@bms-carvolf/core/env", () => ({ mobileApiEnabled: () => true }));
vi.mock("@bms-carvolf/core/server/rate-limit", () => ({ limitByUser: async () => ({ allowed: true }), RATE_LIMITS: { mobileApiUser: {} } }));
vi.mock("@bms-carvolf/core/server/auth/session", () => {
  class ForbiddenError extends Error {}
  const ctx = () => ({
    user: { id: "u1", name: "Neha Joshi", email: "neha@example.test" },
    garage: { id: "g1", name: "Pune Motors", code: "PM", status: "active" },
    staff: { id: "s1", name: "Neha Joshi", roleKey: "manager", roleName: "Manager" },
    branch: { id: "b1", name: "Baner", code: "BN" },
    branches: [],
    memberships: [],
    seesAllBranches: true,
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
const queries = vi.hoisted(() => ({ listVehicles: vi.fn(), getVehicle: vi.fn(), VEHICLE_SORT: ["registration", "year", "service", "created"] }));
vi.mock("@bms-carvolf/core/features/vehicles/queries", () => queries);
const actions = vi.hoisted(() => ({ updateVehicle: vi.fn() }));
vi.mock("@bms-carvolf/core/features/vehicles/actions", () => actions);
// The fuel and transmission names on the vehicle page.
const names = vi.hoisted(() => ({ rows: [] as { name: string }[][] }));
vi.mock("@bms-carvolf/core/server/db", () => ({
  db: { select: () => ({ from: () => ({ where: async () => names.rows.shift() ?? [] }) }) },
}));

const VEHICLE_ID = "4f1c2b9e-8d3a-4c5e-9f00-1a2b3c4d5e6f";
const OWNER_ID = "7a6b5c4d-3e2f-4a1b-8c9d-0e1f2a3b4c5d";
const reader: Access = { modules: ["vehicles"], permissions: { vehicles: ["view"] } };
const bearer = { authorization: "Bearer t.s" };
const get = (path: string) => new Request(`http://x/api/v1/${path}`, { headers: bearer });
const post = (path: string, body: unknown) =>
  new Request(`http://x/api/v1/${path}`, { method: "POST", headers: { ...bearer, "content-type": "application/json" }, body: JSON.stringify(body) });
const none = { params: Promise.resolve({}) };

const row = {
  id: VEHICLE_ID,
  registrationNo: "MH 12 AB 3456",
  make: "Maruti",
  model: "Swift",
  variant: "VXI",
  year: 2021,
  fuel: "petrol",
  fuelName: "Petrol",
  ownerId: OWNER_ID,
  ownerName: "Priya Kulkarni",
  ownerPhone: "+919822012345",
  lastService: "2026-11-02T04:30:00.000Z",
  odometerKm: 45210,
  status: "in_workshop",
};

beforeEach(() => {
  vi.clearAllMocks();
  state.access = reader;
  names.rows = [];
  queries.listVehicles.mockResolvedValue({ rows: [row], total: 1 });
});

describe("GET /api/v1/vehicles", () => {
  it("lists vehicles with the owner nested and the filters passed on", async () => {
    const { GET } = await import("@/app/api/v1/vehicles/route");
    const res = await GET(get("vehicles?status=in_workshop&fuel=petrol&sort=registration.asc&page=2&size=10"), none);
    expect(res.status).toBe(200);
    expect(queries.listVehicles.mock.calls[0]![0]).toMatchObject({ page: 2, size: 10, sort: { field: "registration", dir: "asc" } });
    expect(queries.listVehicles.mock.calls[0]![1]).toEqual({ status: "in_workshop", fuel: "petrol" });
    const { data } = await res.json();
    expect(data).toEqual({
      rows: [
        {
          id: VEHICLE_ID,
          registrationNo: "MH 12 AB 3456",
          make: "Maruti",
          model: "Swift",
          variant: "VXI",
          year: 2021,
          fuel: "petrol",
          fuelName: "Petrol",
          status: "in_workshop",
          owner: { id: OWNER_ID, name: "Priya Kulkarni", phone: "+919822012345" },
          lastService: "2026-11-02T04:30:00.000Z",
          odometerKm: 45210,
        },
      ],
      total: 1,
      page: 2,
      size: 10,
    });
  });

  it("ignores a search in the URL and an unknown status", async () => {
    const { GET } = await import("@/app/api/v1/vehicles/route");
    await GET(get("vehicles?q=Priya&status=sold"), none);
    expect(queries.listVehicles.mock.calls[0]![0].q).toBeUndefined();
    expect(queries.listVehicles.mock.calls[0]![1]).toEqual({ status: undefined, fuel: undefined });
  });

  it("needs vehicles/view", async () => {
    state.access = { modules: ["inventory"], permissions: { inventory: ["view"] } };
    const { GET } = await import("@/app/api/v1/vehicles/route");
    expect((await GET(get("vehicles"), none)).status).toBe(403);
    expect(queries.listVehicles).not.toHaveBeenCalled();
  });
});

describe("POST /api/v1/vehicles/search", () => {
  it("searches with the text from the body, trimmed", async () => {
    const { POST } = await import("@/app/api/v1/vehicles/search/route");
    const res = await POST(post("vehicles/search", { q: "  98220 ", status: "active", page: 1, size: 25 }), none);
    expect(res.status).toBe(200);
    expect(queries.listVehicles.mock.calls[0]![0]).toMatchObject({ q: "98220", page: 1, size: 25 });
    expect(queries.listVehicles.mock.calls[0]![1]).toEqual({ status: "active", fuel: undefined });
    expect((await res.json()).data.total).toBe(1);
  });

  it("needs vehicles/view", async () => {
    state.access = { modules: [], permissions: {} };
    const { POST } = await import("@/app/api/v1/vehicles/search/route");
    expect((await POST(post("vehicles/search", { q: "MH" }), none)).status).toBe(403);
    expect(queries.listVehicles).not.toHaveBeenCalled();
  });
});

describe("GET /api/v1/vehicles/{id}", () => {
  const route = (id: string) => ({ params: Promise.resolve({ id }) });
  const found = {
    vehicle: {
      id: VEHICLE_ID,
      garageId: "g1",
      registrationNo: "MH 12 AB 3456",
      registrationKey: "MH12AB3456",
      make: "Maruti",
      model: "Swift",
      variant: "VXI",
      year: 2021,
      fuel: "petrol",
      transmission: "manual",
      colour: "White",
      vin: "MA3EWDE1S00123456",
      engineNo: null,
      odometerKm: 45210,
      insuranceProvider: "ICICI Lombard",
      insurancePolicyNo: "P-1",
      insuranceExpiry: "2027-03-31",
      pucExpiry: null,
      rcExpiry: null,
      warrantyExpiry: null,
      nextServiceDue: "2027-01-10",
      nextServiceKm: 50000,
      qrToken: "secret-token",
      status: "active",
      notes: null,
      createdBy: "u1",
      rowVersion: 3,
    },
    owner: { id: OWNER_ID, name: "Priya Kulkarni", code: "CU-0001", phone: "+919822012345" },
    jobs: [{ id: "j1", jobNumber: "CVG001_0214", stage: "in_service", checkedInAt: new Date("2026-12-18T05:00:00.000Z"), complaint: "Brake noise", odometerIn: 45210 }],
    activity: [],
    owners: [],
    openJobs: 1,
    lastService: new Date("2026-12-18T05:00:00.000Z"),
    status: "in_workshop",
  };

  it("shows the vehicle page without its QR token or audit columns", async () => {
    queries.getVehicle.mockResolvedValue(found);
    names.rows = [[{ name: "Petrol" }], [{ name: "Manual" }]];
    const { GET } = await import("@/app/api/v1/vehicles/[id]/route");
    const res = await GET(get(`vehicles/${VEHICLE_ID}`), route(VEHICLE_ID));
    expect(res.status).toBe(200);
    expect(queries.getVehicle).toHaveBeenCalledWith(VEHICLE_ID);
    const { data } = await res.json();
    expect(data).toMatchObject({
      id: VEHICLE_ID,
      fuelName: "Petrol",
      transmissionName: "Manual",
      status: "in_workshop",
      openJobs: 1,
      lastService: "2026-12-18T05:00:00.000Z",
      owner: { id: OWNER_ID, name: "Priya Kulkarni", code: "CU-0001", phone: "+919822012345" },
      insurance: { provider: "ICICI Lombard", policyNo: "P-1", expiry: "2027-03-31" },
      nextService: { due: "2027-01-10", km: 50000 },
      jobs: [{ id: "j1", jobNumber: "CVG001_0214", stage: "in_service", checkedInAt: "2026-12-18T05:00:00.000Z", complaint: "Brake noise", odometerIn: 45210 }],
    });
    for (const key of ["qrToken", "garageId", "registrationKey", "createdBy", "rowVersion"]) expect(data).not.toHaveProperty(key);
  });

  it("answers 404 for a vehicle that isn't in this garage", async () => {
    queries.getVehicle.mockResolvedValue(null);
    const { GET } = await import("@/app/api/v1/vehicles/[id]/route");
    const res = await GET(get(`vehicles/${VEHICLE_ID}`), route(VEHICLE_ID));
    expect(res.status).toBe(404);
    expect((await res.json()).error.code).toBe("not_found");
  });

  it("needs vehicles/view", async () => {
    state.access = { modules: [], permissions: {} };
    const { GET } = await import("@/app/api/v1/vehicles/[id]/route");
    expect((await GET(get(`vehicles/${VEHICLE_ID}`), route(VEHICLE_ID))).status).toBe(403);
    expect(queries.getVehicle).not.toHaveBeenCalled();
  });
});

describe("PATCH /api/v1/vehicles/{id}", () => {
  const VARIANT_ID = "1b2c3d4e-5f60-4a1b-8c9d-0e1f2a3b4c5d";
  const route = { params: Promise.resolve({ id: VEHICLE_ID }) };
  const saved = {
    id: VEHICLE_ID, registrationNo: "MH 12 AB 3456", make: "Maruti", model: "Swift", variant: "VXI", variantId: VARIANT_ID, year: 2021,
    fuel: "petrol", transmission: null, colour: "White", vin: null, engineNo: null, odometerKm: 45210, insuranceProvider: "ICICI Lombard",
    insurancePolicyNo: "P-1", insuranceExpiry: "2027-03-31", pucExpiry: null, rcExpiry: null, warrantyExpiry: null, nextServiceDue: null,
    nextServiceKm: 50000, notes: "Keep the old pads", qrToken: "secret-token",
  };
  const patch = async (body: unknown) => {
    const { PATCH } = await import("@/app/api/v1/vehicles/[id]/route");
    return PATCH(new Request(`http://x/api/v1/vehicles/${VEHICLE_ID}`, { method: "PATCH", headers: { ...bearer, "content-type": "application/json" }, body: JSON.stringify(body) }), route);
  };

  beforeEach(() => {
    state.access = { modules: ["vehicles"], permissions: { vehicles: ["view", "edit"] } };
    queries.getVehicle.mockResolvedValue({ vehicle: saved });
    actions.updateVehicle.mockResolvedValue({ ok: true, data: { id: VEHICLE_ID }, message: "Vehicle updated." });
  });

  it("changes only the fields sent and keeps the rest", async () => {
    const res = await patch({ colour: "Red", notes: "", qrToken: "x", customerId: "y" });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ data: { id: VEHICLE_ID }, message: "Vehicle updated." });
    const [id, input] = actions.updateVehicle.mock.calls[0]!;
    expect(id).toBe(VEHICLE_ID);
    expect(input).toMatchObject({
      registrationNo: "MH 12 AB 3456", make: "Maruti", variant: "VXI", variantId: VARIANT_ID, year: "2021", fuel: "petrol", colour: "Red",
      odometerKm: "45210", insuranceExpiry: "2027-03-31", nextServiceKm: "50000", notes: "",
    });
    expect(input.transmission).toBeUndefined();
    for (const key of ["qrToken", "customerId"]) expect(input).not.toHaveProperty(key);
  });

  it("fills in values the web's schema accepts", async () => {
    const { vehicleSchema } = await vi.importActual<typeof import("@bms-carvolf/core/features/vehicles/schemas")>("@bms-carvolf/core/features/vehicles/schemas");
    await patch({ odometerKm: "46000" });
    const parsed = vehicleSchema.safeParse(actions.updateVehicle.mock.calls[0]![1]);
    expect(parsed.error?.issues).toBeUndefined();
    expect(parsed.data).toMatchObject({ odometerKm: 46000, year: 2021, nextServiceKm: 50000, insurancePolicyNo: "P-1" });
  });

  it("drops the Vehicle Master link when the car changes without a new one", async () => {
    await patch({ variant: "ZXI" });
    expect(actions.updateVehicle.mock.calls[0]![1].variantId).toBe("");
    await patch({ variant: "ZXI", variantId: OWNER_ID });
    expect(actions.updateVehicle.mock.calls[1]![1].variantId).toBe(OWNER_ID);
  });

  it("answers with the vehicle that already has the registration", async () => {
    const existing = { id: OWNER_ID, registrationNo: "MH 14 XY 1", make: "Kia", model: "Seltos", ownerName: "Amit" };
    actions.updateVehicle.mockResolvedValue({ ok: true, data: { existing } });
    const res = await patch({ registrationNo: "MH 14 XY 1" });
    expect(res.status).toBe(200);
    expect((await res.json()).data).toEqual({ existing });
  });

  it("passes on field errors", async () => {
    actions.updateVehicle.mockResolvedValue({ ok: false, message: "Check the highlighted fields.", fieldErrors: { year: ["Enter a year."] } });
    const res = await patch({ year: "12" });
    expect(res.status).toBe(422);
    expect((await res.json()).error.fieldErrors).toEqual({ year: ["Enter a year."] });
  });

  it("answers 404 for a vehicle that isn't in this garage", async () => {
    queries.getVehicle.mockResolvedValue(null);
    expect((await patch({ colour: "Red" })).status).toBe(404);
    expect(actions.updateVehicle).not.toHaveBeenCalled();
  });

  it("needs vehicles/edit", async () => {
    state.access = reader;
    expect((await patch({ colour: "Red" })).status).toBe(403);
    expect(queries.getVehicle).not.toHaveBeenCalled();
    expect(actions.updateVehicle).not.toHaveBeenCalled();
  });
});
