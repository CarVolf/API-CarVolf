/**
 * Stock quantities are numeric(14,3) strings in the database (litres, kg). Parse and
 * compare them as integer thousandths so no floating-point error creeps in.
 */
const SCALE = 1000;

/** "3.5" → 3500 (thousandths). Throws on more than 3 decimals or non-numbers. */
export function toMilli(value: string | number): number {
  const s = String(value).trim();
  if (!/^-?\d+(\.\d{1,3})?$/.test(s)) throw new RangeError(`Not a quantity: ${value}`);
  const [whole, frac = ""] = s.replace("-", "").split(".");
  const milli = Number(whole) * SCALE + Number(frac.padEnd(3, "0"));
  return s.startsWith("-") ? -milli : milli;
}

/** 3500 → "3.5", 2000 → "2". */
export function fromMilli(milli: number): string {
  const sign = milli < 0 ? "-" : "";
  const abs = Math.abs(milli);
  const whole = Math.floor(abs / SCALE);
  const frac = String(abs % SCALE).padStart(3, "0").replace(/0+$/, "");
  return `${sign}${whole}${frac ? `.${frac}` : ""}`;
}

/** Display: "3.5 litre", "12 nos". */
export function formatQty(value: string | number, unit?: string | null): string {
  const q = fromMilli(toMilli(value));
  return unit ? `${q} ${unit}` : q;
}

export function isPositiveQty(value: string): boolean {
  try {
    return toMilli(value) > 0;
  } catch {
    return false;
  }
}
