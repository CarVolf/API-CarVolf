import { describe, expect, it } from "vitest";
import { adjustStockSchema, partSchema, partToInput, type PartInput } from "@bms-carvolf/core/features/inventory/parts/schemas";
import {
  availableOf,
  fitsLabel,
  formatAgo,
  partNumberPrefix,
  partNumberPrefixFor,
  signedQty,
  stockStatusOf,
  suggestPartNumber,
  toCsv,
  withRunningBalance,
} from "@bms-carvolf/core/features/inventory/parts/stock-helpers";

describe("stockStatusOf", () => {
  it("is out of stock at or below zero available", () => {
    expect(stockStatusOf("0", "5")).toBe("out_of_stock");
    expect(stockStatusOf("0", null)).toBe("out_of_stock");
    expect(stockStatusOf("-1", "0")).toBe("out_of_stock");
  });
  it("is low at or below the reorder level", () => {
    expect(stockStatusOf("5", "5.000")).toBe("low_stock");
    expect(stockStatusOf("0.5", "1")).toBe("low_stock");
  });
  it("is in stock above the reorder level, or with none set", () => {
    expect(stockStatusOf("5.001", "5")).toBe("in_stock");
    expect(stockStatusOf("1", null)).toBe("in_stock");
    expect(stockStatusOf("1", "")).toBe("in_stock");
  });
});

describe("ledger helpers", () => {
  it("computes the running balance oldest→newest and returns newest first", () => {
    const rows = withRunningBalance([
      { id: "a", quantity: "10.000" },
      { id: "b", quantity: "-2.5" },
      { id: "c", quantity: "0.1" },
      { id: "d", quantity: "-0.2" },
    ]);
    expect(rows.map((r) => r.id)).toEqual(["d", "c", "b", "a"]);
    expect(rows.map((r) => r.balance)).toEqual(["7.4", "7.6", "7.5", "10"]);
  });
  it("handles an empty ledger", () => {
    expect(withRunningBalance([])).toEqual([]);
  });
  it("signs quantities and computes available exactly", () => {
    expect(signedQty("5.000")).toBe("+5");
    expect(signedQty("-0.250")).toBe("-0.25");
    expect(availableOf("0.3", "0.1")).toBe("0.2");
    expect(availableOf(null, null)).toBe("0");
  });
});

describe("labels and suggestions", () => {
  it("describes fitment", () => {
    expect(fitsLabel(true, ["Swift"])).toBe("Universal");
    expect(fitsLabel(false, ["Swift", "Dzire"])).toBe("Fits Swift, Dzire");
    expect(fitsLabel(false, ["Swift", "Dzire", "Baleno", "Ertiga", "Brezza"])).toBe("Fits Swift, Dzire, Baleno +2");
    expect(fitsLabel(false, [])).toBe("No models linked");
  });
  it("builds part number prefixes from category names", () => {
    expect(partNumberPrefix("Engine Oil & Fluids")).toBe("EOF");
    expect(partNumberPrefix("Filters")).toBe("FIL");
    expect(partNumberPrefix("Body Parts")).toBe("BP");
    expect(partNumberPrefix(null)).toBe("PRT");
  });
  it("builds part number prefixes from name, brand, make and model", () => {
    expect(partNumberPrefixFor({ name: "Brake pads — front", brand: "Bosch", make: "Maruti Suzuki", model: "Swift" })).toBe("BPF-BOS-MS-SWI");
    expect(partNumberPrefixFor({ name: "Engine Oil", brand: "Castrol" })).toBe("EO-CAS");
    expect(partNumberPrefixFor({ name: "Wiper", brand: "  ", make: null, model: "City" })).toBe("WIP-CIT");
    expect(partNumberPrefixFor({ name: "", brand: "", make: "", model: "" })).toBe("");
    expect(suggestPartNumber(partNumberPrefixFor({ name: "Air Filter", brand: "Bosch" }), ["AF-BOS-001", "AF-BOS-MS-SWI-007"])).toBe("AF-BOS-002");
  });
  it("suggests the next free number for a prefix", () => {
    expect(suggestPartNumber("FIL", [])).toBe("FIL-001");
    expect(suggestPartNumber("FIL", ["FIL-001", "fil-009", "FIL-X", "FILTER-020", "BP-050"])).toBe("FIL-010");
  });
  it("formats relative times", () => {
    const now = new Date("2027-01-12T10:00:00Z");
    expect(formatAgo(new Date("2027-01-12T09:59:40Z"), now)).toBe("just now");
    expect(formatAgo(new Date("2027-01-12T09:48:00Z"), now)).toBe("12 min ago");
    expect(formatAgo(new Date("2027-01-12T07:00:00Z"), now)).toBe("3 hr ago");
    expect(formatAgo(new Date("2027-01-11T09:00:00Z"), now)).toBe("yesterday");
    expect(formatAgo(new Date("2027-01-08T09:00:00Z"), now)).toBe("4 days ago");
  });
});

describe("toCsv", () => {
  it("quotes separators and neutralises formulas", () => {
    const csv = toCsv(["A", "B"], [["Pads, front", '6" wiper'], ["=SUM(A1)", -2.5], [null, "@cmd"]]);
    expect(csv).toBe('A,B\r\n"Pads, front","6"" wiper"\r\n\'=SUM(A1),-2.5\r\n,\'@cmd\r\n');
  });
});

const base: PartInput = {
  name: "Brake pads — front",
  partNumber: "bp-sw-1102",
  type: "part",
  categoryId: "",
  brandId: "",
  brandCustom: "",
  isUniversal: false,
  modelIds: ["0194c7a2-0000-7000-8000-000000000001"],
  unit: "set",
  hsnCode: "8708",
  taxRate: "1800",
  purchasePrice: "1,250.50",
  sellingPrice: "1800",
  mrp: "",
  reorderLevel: "4",
  maxLevel: "",
  rack: "",
  shelf: "",
  openingStock: "2.500",
  description: "",
};

describe("partSchema", () => {
  it("normalises prices to paise, quantities and the part number", () => {
    const v = partSchema.parse(base);
    expect(v.partNumber).toBe("BP-SW-1102");
    expect(v.purchasePrice).toBe(125050);
    expect(v.sellingPrice).toBe(180000);
    expect(v.mrp).toBeUndefined();
    expect(v.taxRate).toBe(1800);
    expect(v.openingStock).toBe("2.5");
  });
  it("requires models unless universal", () => {
    expect(partSchema.safeParse({ ...base, modelIds: [] }).success).toBe(false);
    expect(partSchema.safeParse({ ...base, modelIds: [], isUniversal: true }).success).toBe(true);
  });
  it("rejects bad money, quantities, tax rates and MRP below selling", () => {
    expect(partSchema.safeParse({ ...base, sellingPrice: "" }).success).toBe(false);
    expect(partSchema.safeParse({ ...base, sellingPrice: "12.345" }).success).toBe(false);
    expect(partSchema.safeParse({ ...base, reorderLevel: "1.2345" }).success).toBe(false);
    expect(partSchema.safeParse({ ...base, taxRate: "1500" }).success).toBe(false);
    expect(partSchema.safeParse({ ...base, mrp: "1700" }).success).toBe(false);
    expect(partSchema.safeParse({ ...base, reorderLevel: "10", maxLevel: "5" }).success).toBe(false);
  });
  it("needs a name for a custom brand", () => {
    expect(partSchema.safeParse({ ...base, brandId: "__custom" }).success).toBe(false);
    expect(partSchema.safeParse({ ...base, brandId: "__custom", brandCustom: "Bosch" }).success).toBe(true);
  });
  it("round-trips a stored part into drawer values", () => {
    const input = partToInput(
      {
        name: "Engine Oil 10W-30 (Loose)",
        partNumber: "EO-10W30-1L",
        type: "consumable",
        categoryId: null,
        brandId: null,
        brand: "Mobil",
        isUniversal: true,
        unit: "litre",
        hsnCode: "2710",
        taxRate: 1800,
        purchasePrice: 41050,
        sellingPrice: 52000,
        mrp: null,
        reorderLevel: "20.000",
        maxLevel: null,
        description: null,
      },
      [],
      { rack: "R1", shelf: null },
    );
    expect(input).toMatchObject({ brandId: "__custom", brandCustom: "Mobil", purchasePrice: "410.50", sellingPrice: "520", reorderLevel: "20", rack: "R1" });
    expect(partSchema.parse(input).purchasePrice).toBe(41050);
  });
});

describe("adjustStockSchema", () => {
  const ok = { partId: "0194c7a2-0000-7000-8000-000000000001", direction: "add" as const, quantity: "1.5", reason: "correction" as const, note: "" };
  it("accepts a valid adjustment and normalises the quantity", () => {
    expect(adjustStockSchema.parse({ ...ok, quantity: "1.500" }).quantity).toBe("1.5");
  });
  it("rejects zero, negative or over-precise quantities", () => {
    expect(adjustStockSchema.safeParse({ ...ok, quantity: "0" }).success).toBe(false);
    expect(adjustStockSchema.safeParse({ ...ok, quantity: "-1" }).success).toBe(false);
    expect(adjustStockSchema.safeParse({ ...ok, quantity: "1.0001" }).success).toBe(false);
  });
  it("matches reasons to the direction", () => {
    expect(adjustStockSchema.safeParse({ ...ok, reason: "damaged" }).success).toBe(false);
    expect(adjustStockSchema.safeParse({ ...ok, direction: "remove", reason: "damaged" }).success).toBe(true);
    expect(adjustStockSchema.safeParse({ ...ok, direction: "remove", reason: "customer_return" }).success).toBe(false);
  });
});
