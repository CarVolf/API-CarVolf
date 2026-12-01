import { describe, expect, it } from "vitest";
import { pickPartNumber } from "@/features/inventory/parts/part-number-scanner";

describe("part number from a scanned code", () => {
  it("takes a bare code from a barcode", () => {
    expect(pickPartNumber("16510-61m00")).toBe("16510-61M00");
    expect(pickPartNumber("8901234567890")).toBe("8901234567890");
  });

  it("finds a labelled part number in a QR code", () => {
    expect(pickPartNumber("P/N: 16510-61M00\nQty 1\nMaruti Suzuki")).toBe("16510-61M00");
    expect(pickPartNumber("PART NO 04465-0K240")).toBe("04465-0K240");
    expect(pickPartNumber("OEM: 31110-1R000")).toBe("31110-1R000");
  });

  it("ignores links and sentences, so the scan keeps looking", () => {
    expect(pickPartNumber("https://example.in/p/123")).toBeNull();
    expect(pickPartNumber("Genuine parts only")).toBeNull();
    expect(pickPartNumber("x")).toBeNull();
  });
});
