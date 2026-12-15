import { describe, expect, it, vi } from "vitest";
import { lazyObject } from "@bms-carvolf/core/lib/lazy";

class Counter {
  #n = 0;
  label = "counter";
  inc() {
    return ++this.#n;
  }
}

describe("lazyObject", () => {
  it("creates nothing until first use, then reuses one instance", () => {
    const create = vi.fn(() => new Counter());
    const c = lazyObject(create);
    expect(create).not.toHaveBeenCalled();
    expect(c.label).toBe("counter");
    expect(c.inc()).toBe(1);
    expect(c.inc()).toBe(2);
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("binds methods to the real object (private fields, detached calls)", () => {
    const c = lazyObject(() => new Counter());
    const { inc } = c;
    expect(inc()).toBe(1);
    expect(c instanceof Counter).toBe(true);
    expect("inc" in c).toBe(true);
  });

  it("keeps throwing when creation fails instead of caching a broken value", () => {
    const create = vi.fn(() => {
      throw new Error("missing config");
    });
    const c = lazyObject<{ x: number }>(create);
    expect(() => c.x).toThrow("missing config");
    expect(() => c.x).toThrow("missing config");
    expect(create).toHaveBeenCalledTimes(2);
  });
});
