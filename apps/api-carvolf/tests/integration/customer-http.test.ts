import { spawn, type ChildProcess } from "node:child_process";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { createServer, type AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "@bms-carvolf/database/schema";

/*
 * The customer's whole journey over HTTP against a running CarVolf-API (`next dev`), so Next's own
 * routing and the proxy are included: code, sign-in, vehicle, garage, request, the garage's
 * confirmation, cancellation, account deletion. The code is read from the email, which
 * development writes to a file. The garage confirms through its own service code: its screens are in
 * BMS-CarVolf. Next runs one dev server per app, so stop `pnpm dev` before running this file.
 */
const url = process.env.TEST_DATABASE_URL;
const ROOT = path.resolve(import.meta.dirname, "../..");

const freePort = () =>
  new Promise<number>((done, fail) => {
    const s = createServer().once("error", fail).listen(0, "127.0.0.1", () => {
      const { port } = s.address() as AddressInfo;
      s.close(() => done(port));
    });
  });

describe.skipIf(!url)("customer journey over HTTP (integration)", () => {
  const pool = new Pool({ connectionString: url, max: 1 });
  const db = drizzle(pool, { schema, casing: "snake_case" });
  const stamp = String(Date.now()).slice(-8);
  const mobile = `8${stamp}7`;
  const email = `http-journey-${stamp}@example.test`;
  let outbox = "";
  const key = crypto.randomUUID();
  let server: ChildProcess;
  let output = "";
  let origin = "";
  let token = "";
  const ids = { garage: "", branch: "", service: "", user: `http-${stamp}` };

  async function send(method: string, route: string, body?: unknown, headers: Record<string, string> = {}) {
    const res = await fetch(`${origin}/api/customer/v1/${route}`, {
      method,
      redirect: "manual",
      headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(body === undefined ? {} : { "content-type": "application/json" }), ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    return { status: res.status, headers: res.headers, json: text.startsWith("{") ? JSON.parse(text) : text };
  }
  const until = async (what: string, ready: () => Promise<boolean> | boolean, seconds: number) => {
    for (const end = Date.now() + seconds * 1000; Date.now() < end; ) {
      if (await ready()) return;
      if (server.exitCode !== null) break;
      await new Promise((r) => setTimeout(r, 150));
    }
    throw new Error(`${what} didn't happen. Server output:\n${output.slice(-3000)}`);
  };

  beforeAll(async () => {
    const [g] = await db.insert(schema.garage).values({ code: `HTP${stamp}`, name: `Shree Auto Care ${stamp}`, status: "active", profile: { preferences: { onlineBookings: true } } }).returning();
    ids.garage = g!.id;
    await db.insert(schema.garageModuleOverride).values(["appointments", "job_services"].map((moduleKey) => ({ garageId: ids.garage, moduleKey, enabled: true })));
    const [b] = await db.insert(schema.branch).values({ garageId: ids.garage, code: "MAIN", name: "Main", isPrimary: true }).returning();
    const [s] = await db.insert(schema.garageService).values({ garageId: ids.garage, name: "AC Service", minutes: 120, price: 189900 }).returning();
    Object.assign(ids, { branch: b!.id, service: s!.id });
    await db.insert(schema.user).values({ id: ids.user, name: "Sunita Rao", email: `${ids.user}@example.test` });

    outbox = await mkdtemp(path.join(tmpdir(), "carvolf-emails-"));
    const port = await freePort();
    origin = `http://127.0.0.1:${port}`;
    server = spawn(process.execPath, [path.join(ROOT, "node_modules/next/dist/bin/next"), "dev", "--port", String(port), "--hostname", "127.0.0.1"], {
      cwd: ROOT,
      detached: true,
      env: {
        ...process.env,
        NODE_ENV: "development",
        DATABASE_URL: url,
        APP_SURFACE: "api",
        CONSOLE_BETTER_AUTH_SECRET: "console-only-test-secret-not-the-garage-one-0000",
        CONSOLE_APP_URL: "http://localhost:3001",
        LINK_SIGNING_SECRET: "link-signing-test-secret-shared-by-both-0000000",
        MOBILE_API_ENABLED: "true",
        CUSTOMER_API_ENABLED: "true",
        CUSTOMER_AUTH_SECRET: "customer-only-test-secret-not-a-staff-one-00000",
        LOCAL_EMAIL_DIR: outbox,
        // Whatever the developer has set: this test sends nothing.
        RESEND_API_KEY: "",
        EMAIL_FROM: "",
        CUSTOMER_GOOGLE_CLIENT_ID: "",
      },
    });
    for (const stream of [server.stdout, server.stderr]) stream!.on("data", (d: Buffer) => (output += d.toString()));
    await until("The server start", () => fetch(`${origin}/api/health`).then(() => true, () => false), 60);
  }, 90_000);

  afterAll(async () => {
    // The whole group: `next dev` starts its server as a child of its own.
    if (server?.pid && server.exitCode === null) {
      const gone = new Promise((r) => server.once("exit", r));
      process.kill(-server.pid, "SIGTERM");
      await gone;
    }
    await db.delete(schema.customerAccount).where(eq(schema.customerAccount.email, email));
    await db.delete(schema.appointment).where(eq(schema.appointment.garageId, ids.garage));
    await db.delete(schema.branch).where(eq(schema.branch.garageId, ids.garage));
    await db.delete(schema.garage).where(eq(schema.garage.id, ids.garage));
    await db.delete(schema.user).where(eq(schema.user.id, ids.user));
    await pool.end();
    if (outbox) await rm(outbox, { recursive: true, force: true });
  }, 30_000);

  it("goes from code to request, confirmation, cancellation and deletion", async () => {
    expect((await send("POST", "auth/google", { idToken: "x" })).json.error.code).toBe("google_unavailable");
    expect((await send("POST", "auth/code", { email })).status).toBe(200);
    const [file] = (await readdir(outbox)).filter((f) => f.endsWith(".txt"));
    const mail = await readFile(path.join(outbox, file!), "utf8");
    expect(mail).toContain(`To: ${email}`);
    const signedIn = await send("POST", "auth/verify", { email, code: /: (\d{6})$/m.exec(mail)?.[1] });
    expect(signedIn.json.data, output.slice(-2000)).toMatchObject({ state: "needs_details", customer: { email, mobile: null, name: "" } });
    expect(signedIn.headers.get("set-cookie")).toBeNull();
    token = signedIn.json.data.token;
    expect((await send("PATCH", "me", { name: "Ramesh Sharma", mobile, consentVersion: "2026-12-31" })).json.data.state).toBe("signed_in");

    const car = (await send("POST", "vehicles", { registration: "RJ14CB7781", make: "Maruti Suzuki", model: "Swift VXi", fuel: "Petrol" })).json.data;
    const found = (await send("POST", "garages/search", { query: `Care ${stamp}` })).json.data;
    expect(found.map((g: { id: string }) => g.id)).toEqual([ids.garage]);

    // The next Monday to Saturday at least two days off, inside the default hours.
    let day = new Date(Date.now() + 330 * 60_000 + 2 * 864e5);
    if (day.getUTCDay() === 0) day = new Date(day.getTime() + 864e5);
    const date = day.toISOString().slice(0, 10);
    const body = { garageId: ids.garage, vehicleId: car.id, serviceIds: [ids.service], preferredTime: `${date}T10:00` };
    const made = await send("POST", "appointments", body, { "idempotency-key": key });
    expect([made.status, made.json.data?.status], JSON.stringify(made.json)).toEqual([201, "requested"]);
    expect((await send("POST", "appointments", body, { "idempotency-key": key })).json.data.id).toBe(made.json.data.id);

    const { confirmAppointment } = await import("@bms-carvolf/core/features/appointments/service");
    const branch = { id: ids.branch };
    const staff = { user: { id: ids.user, name: "Sunita Rao", email: "" }, garage: { id: ids.garage }, staff: { roleName: "Garage Admin" }, branch, branches: [branch] };
    await db.transaction((tx) => confirmAppointment(tx as never, staff as never, made.json.data.id, { date, time: "12:30" }));
    expect((await send("GET", `appointments/${made.json.data.id}`)).json.data).toMatchObject({ status: "confirmed", confirmedFor: `${date}T12:30`, services: ["AC Service"] });

    expect((await send("POST", `appointments/${made.json.data.id}/cancel`, { reason: "Change of plans" })).json.data).toMatchObject({ status: "cancelled", cancelledBy: "customer" });
    expect((await send("GET", "appointments")).json.data).toHaveLength(1);

    // The same token at the staff API, through Next's routing.
    expect((await fetch(`${origin}/api/v1/me`, { headers: { authorization: `Bearer ${token}` } })).status).toBe(401);
    expect((await send("DELETE", "me")).status).toBe(200);
    expect((await send("GET", "me")).status).toBe(401);
    expect(output).not.toMatch(new RegExp(`${mobile}|${email}|Ramesh`));
  }, 90_000);
});
