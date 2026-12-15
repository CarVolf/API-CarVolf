import { describe, expect, it } from "vitest";
import { fittingCatalogue, partFits } from "@bms-carvolf/core/features/job-sheets/fitment";

const swift = "m-swift";
const creta = "m-creta";
const pads = { id: "pads", isUniversal: false, modelIds: [swift] };
const oil = { id: "oil", isUniversal: true, modelIds: [] };
const filter = { id: "filter", isUniversal: false, modelIds: [creta] };
const legacy = { id: "legacy", isUniversal: false, modelIds: [] };

describe("part fitment", () => {
  it("offers universal parts and parts linked to the vehicle's model", () => {
    expect(partFits(pads, swift)).toBe(true);
    expect(partFits(oil, swift)).toBe(true);
    expect(partFits(filter, swift)).toBe(false);
  });

  it("offers everything for a vehicle without a master model, and keeps parts with no fitment recorded", () => {
    expect(partFits(filter, null)).toBe(true);
    expect(partFits(legacy, swift)).toBe(true);
  });

  it("cuts the picker list and each service's parts to what fits", () => {
    const services = [{ id: "svc", parts: [{ partId: "pads" }, { partId: "filter" }] }];
    const r = fittingCatalogue({ parts: [pads, oil, filter], services }, swift);
    expect(r.parts.map((p) => p.id)).toEqual(["pads", "oil"]);
    expect(r.services[0]!.parts.map((p) => p.partId)).toEqual(["pads"]);
    expect(fittingCatalogue({ parts: [pads, filter], services }, null).parts).toHaveLength(2);
  });
});
