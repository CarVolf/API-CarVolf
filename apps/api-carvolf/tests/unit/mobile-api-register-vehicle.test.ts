import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Access } from "@bms-carvolf/authorization/access";

/*
 * Register Vehicle for the app (Create Job Card): GET /api/v1/options/customer-vehicle and POST
 * /api/v1/customer-vehicles. The real routes and apiRoute run; the session, rate limit and the web's actions are
 * faked. The create rules themselves are the web's createCustomerWithVehicle.
 */
const state = vi.hoisted(() => ({ access: null as null | Access }));

vi.mock("@bms-carvolf/core/env", () => ({ mobileApiEnabled: () => true }));
vi.mock("@bms-carvolf/core/server/rate-limit", () => ({ limitByUser: async () => ({ allowed: true }), RATE_LIMITS: { mobileApiUser: {} } }));
vi.mock("@bms-carvolf/core/server/auth/session", () => {
  class ForbiddenError extends Error {}
  const ctx = () => ({
    user: { id: "u1", name: "Asha Rao", email: "asha@example.test" },
    garage: { id: "g1", name: "Pune Motors", code: "PM", status: "active" },
    staff: { id: "s1", name: "Asha Rao", roleKey: "garage_admin", roleName: "Garage Admin" },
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
const actions = vi.hoisted(() => ({ customerVehicleFormOptions: vi.fn(), createCustomerWithVehicle: vi.fn() }));
vi.mock("@bms-carvolf/core/features/customers/customer-vehicle-actions", () => actions);

const creator: Access = { modules: ["vehicles", "customers"], permissions: { vehicles: ["view", "create"], customers: ["view", "create"] } };
const viewer: Access = { modules: ["vehicles"], permissions: { vehicles: ["view"] } };
const bearer = { authorization: "Bearer t.s", "content-type": "application/json" };
const route = <P>(params: P) => ({ params: Promise.resolve(params) });
const post = (body: unknown) => new Request("http://x/api/v1/customer-vehicles", { method: "POST", headers: bearer, body: JSON.stringify(body) });
const vehicle = { registrationNo: "RJ14-UF-9666", make: "Maruti Suzuki", model: "Swift", fuel: "petrol", odometerKm: "42500" };

beforeEach(() => {
  state.access = creator;
  vi.clearAllMocks();
});

describe("GET /api/v1/options/customer-vehicle", () => {
  it("answers the web's vehicle master and locations", async () => {
    const data = { master: { makes: [{ id: "m1", name: "Maruti Suzuki" }], models: [], variants: [], fuels: [], transmissions: [] }, locations: { states: [], cities: [] } };
    actions.customerVehicleFormOptions.mockResolvedValue({ ok: true, data });
    const { GET } = await import("@/app/api/v1/options/customer-vehicle/route");
    const res = await GET(new Request("http://x/api/v1/options/customer-vehicle", { headers: bearer }), route({}));
    expect(res.status).toBe(200);
    expect((await res.json()).data).toEqual(data);
  });

  it("refuses someone without vehicles/view with 403 before reading anything", async () => {
    state.access = { modules: [], permissions: {} };
    const { GET } = await import("@/app/api/v1/options/customer-vehicle/route");
    const res = await GET(new Request("http://x/api/v1/options/customer-vehicle", { headers: bearer }), route({}));
    expect(res.status).toBe(403);
    expect(actions.customerVehicleFormOptions).not.toHaveBeenCalled();
  });
});

describe("POST /api/v1/customer-vehicles", () => {
  it("registers through createCustomerWithVehicle and answers 201", async () => {
    const saved = { customerId: "c1", customerName: "Ravi Sharma", customerCode: "CU-0007", customerPhone: "+919829012345", vehicleId: "v1", registrationNo: "RJ14-UF-9666", make: "Maruti Suzuki", model: "Swift", modelId: null, odometerKm: 42500 };
    actions.createCustomerWithVehicle.mockResolvedValue({ ok: true, data: saved, message: "Ravi Sharma (CU-0007) and RJ14-UF-9666 added." });
    const { POST } = await import("@/app/api/v1/customer-vehicles/route");
    const customer = { type: "individual", name: "Ravi Sharma", phone: "9829012345", whatsappSame: true, preferredChannel: "whatsapp", stateId: "st1", cityId: "ci1", pincode: "302004" };
    const res = await POST(post({ existingCustomerId: "", customer, vehicle, garageId: "other" }), route({}));
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ data: saved, message: "Ravi Sharma (CU-0007) and RJ14-UF-9666 added." });
    expect(actions.createCustomerWithVehicle).toHaveBeenCalledWith({ existingCustomerId: "", customer, vehicle, allowDuplicatePhone: false });
  });

  it("answers 200 and creates nothing for a used mobile or a registration already in the garage", async () => {
    const { POST } = await import("@/app/api/v1/customer-vehicles/route");
    actions.createCustomerWithVehicle.mockResolvedValueOnce({ ok: true, data: { duplicates: [{ id: "c2", name: "Ravi S.", code: "CU-0002" }] } });
    const dup = await POST(post({ customer: {}, vehicle }), route({}));
    expect(dup.status).toBe(200);
    expect((await dup.json()).data.duplicates).toHaveLength(1);

    actions.createCustomerWithVehicle.mockResolvedValueOnce({ ok: true, data: { existing: { id: "v9", registrationNo: "RJ14-UF-9666", make: "Maruti Suzuki", model: "Swift", ownerName: "Priya" } } });
    const existing = await POST(post({ existingCustomerId: "c1", vehicle, allowDuplicatePhone: true }), route({}));
    expect(existing.status).toBe(200);
    expect((await existing.json()).data.existing.registrationNo).toBe("RJ14-UF-9666");
    expect(actions.createCustomerWithVehicle.mock.calls[1]![0]).toMatchObject({ existingCustomerId: "c1", allowDuplicatePhone: true });
  });

  it("passes field errors on as 422, and refuses someone without vehicles/create with 403 first", async () => {
    actions.createCustomerWithVehicle.mockResolvedValue({ ok: false, message: "Check the highlighted fields.", fieldErrors: { "vehicle.fuel": ["Choose the fuel type."] } });
    const { POST } = await import("@/app/api/v1/customer-vehicles/route");
    const res = await POST(post({ vehicle }), route({}));
    expect(res.status).toBe(422);
    expect((await res.json()).error.fieldErrors["vehicle.fuel"]).toEqual(["Choose the fuel type."]);

    state.access = viewer;
    vi.clearAllMocks();
    const refused = await POST(post({ vehicle }), route({}));
    expect(refused.status).toBe(403);
    expect(actions.createCustomerWithVehicle).not.toHaveBeenCalled();
  });
});
