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
/** How each stored unit reads. "nos" (the stored key for counted items) reads as piece. */
const UNIT_NAMES: Record<string, [one: string, many: string]> = {
  nos: ["piece", "pieces"],
  piece: ["piece", "pieces"],
  litre: ["litre", "litres"],
  can: ["can", "cans"],
  // No longer offered for new parts; kept so parts already saved in kg still read right.
  kg: ["kg", "kg"],
  set: ["set", "sets"],
  pair: ["pair", "pairs"],
};

/** A unit's name for labels and pickers: "Piece", "Litre", "Can". */
export function unitName(unit: string | null | undefined): string {
  if (!unit) return "";
  const one = UNIT_NAMES[unit]?.[0] ?? unit;
  return one.charAt(0).toUpperCase() + one.slice(1);
}

export function formatQty(value: string | number, unit?: string | null): string {
  const q = fromMilli(toMilli(value));
  if (!unit) return q;
  const names = UNIT_NAMES[unit];
  return `${q} ${names ? (q === "1" ? names[0] : names[1]) : unit}`;
}

export function isPositiveQty(value: string): boolean {
  try {
    return toMilli(value) > 0;
  } catch {
    return false;
  }
}
