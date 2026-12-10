import { describe, expect, it } from "vitest";
import { notificationHref, notificationModule, pushEnabled } from "@bms-carvolf/core/features/notifications/rules";
import { DEFAULT_ALERT_SETTINGS, parseAlertSettings } from "@bms-carvolf/core/features/settings/settings-schemas";
import { gatePassSchema } from "@bms-carvolf/core/features/delivery/schemas";

describe("more notification events", () => {
  it("opens each new event where its record lives", () => {
    expect(notificationHref({ type: "vehicle_delivered", entityType: "job", entityId: "j1" })).toBe("/completed/j1");
    expect(notificationHref({ type: "rating_received", entityType: "job", entityId: "j1" })).toBe("/completed/j1");
    expect(notificationHref({ type: "stock_updated", entityType: "part", entityId: "p1" })).toBe("/inventory/parts/p1");
    expect(notificationHref({ type: "stock_updated", entityType: "purchase_order", entityId: "po1" })).toBe("/inventory/purchase-orders/po1");
    expect(notificationHref({ type: "stock_updated", entityType: "stock", entityId: "b1" })).toBe("/inventory/part-in");
    expect(notificationHref({ type: "estimate_decided", entityType: "estimate", entityId: "e1" })).toBe("/estimates/e1");
  });

  it("needs the module that opens it", () => {
    expect(notificationModule({ type: "vehicle_delivered", entityType: "job" })).toBe("completed");
    expect(notificationModule({ type: "rating_received", entityType: "job" })).toBe("completed");
    expect(notificationModule({ type: "stock_updated", entityType: "purchase_order" })).toBe("inventory");
    expect(notificationModule({ type: "vehicle_ready", entityType: "job" })).toBe("delivery");
  });

  it("is on in the app by default, and garages with older saved settings get the default", () => {
    for (const e of ["stock_updated", "estimate_decided", "vehicle_delivered", "rating_received"] as const) {
      expect(pushEnabled(DEFAULT_ALERT_SETTINGS, e)).toBe(true);
      expect(DEFAULT_ALERT_SETTINGS.events[e].email).toBe(false);
    }
    const saved = parseAlertSettings({ events: { low_stock: { email: false, whatsapp: false, sms: false, push: false } } });
    expect(pushEnabled(saved, "low_stock")).toBe(false);
    expect(pushEnabled(saved, "rating_received")).toBe(true);
  });
});

describe("gate pass ID", () => {
  const base = { receiverName: "Ritu Mittal", receiverPhone: "9829012345", relation: "owner", odometerOut: "45210" };

  it("is optional", () => {
    const r = gatePassSchema.safeParse({ ...base, idProofType: "", idProofLast4: "" });
    expect(r.success).toBe(true);
    expect(r.data?.idProofType).toBeUndefined();
  });

  it("still checks the last 4 when given, and needs the ID type with them", () => {
    expect(gatePassSchema.safeParse({ ...base, idProofType: "aadhaar", idProofLast4: "4821" }).success).toBe(true);
    expect(gatePassSchema.safeParse({ ...base, idProofType: "aadhaar", idProofLast4: "123456789012" }).success).toBe(false);
    expect(gatePassSchema.safeParse({ ...base, idProofLast4: "4821" }).error?.issues[0]?.path).toEqual(["idProofType"]);
  });
});
