import { describe, expect, it } from "vitest";
import { capitalizeFirst, shouldCapitalize } from "@bms-carvolf/ui/capitalize";

describe("first-letter capital in text fields", () => {
  it("applies to plain text fields and textareas", () => {
    expect(shouldCapitalize({})).toBe(true);
    expect(shouldCapitalize({ type: "text", autoComplete: "off" })).toBe(true);
  });

  it("skips fields where a capital would be wrong", () => {
    expect(shouldCapitalize({ type: "email" })).toBe(false);
    expect(shouldCapitalize({ type: "password" })).toBe(false);
    expect(shouldCapitalize({ inputMode: "tel" })).toBe(false);
    expect(shouldCapitalize({ inputMode: "numeric" })).toBe(false);
    expect(shouldCapitalize({ autoComplete: "one-time-code" })).toBe(false);
    expect(shouldCapitalize({ autoCapitalize: "none" })).toBe(false);
    expect(shouldCapitalize({ className: "font-mono uppercase" })).toBe(false);
    expect(shouldCapitalize({ readOnly: true })).toBe(false);
  });

  it("capitalises the first letter of every word and leaves the rest as typed", () => {
    const run = (value: string) => {
      const el = { value, selectionStart: value.length, selectionEnd: value.length, setSelectionRange() {} } as unknown as HTMLInputElement;
      capitalizeFirst(el);
      return el.value;
    };
    expect(run("brake noise from front left")).toBe("Brake Noise From Front Left");
    expect(run("ac not cooling\nwiper blade")).toBe("Ac Not Cooling\nWiper Blade");
    expect(run("check AC and iPhone holder")).toBe("Check AC And IPhone Holder");
    expect(run("front-left (driver side)")).toBe("Front-Left (Driver Side)");
    expect(run("www.example.in")).toBe("www.example.in");
    expect(run("rahul@gmail.com")).toBe("rahul@gmail.com");
  });
});
