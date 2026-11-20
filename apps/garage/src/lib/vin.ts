/**
 * What a VIN says on its own (ISO 3779): the maker from the first three characters (WMI) and
 * the model year from the tenth. Only makers built in India and common here are listed; an
 * unknown WMI simply fills nothing. No network lookup.
 */
const WMI: Record<string, string> = {
  MA3: "Maruti Suzuki",
  MBH: "Maruti Suzuki",
  MAL: "Hyundai",
  MAT: "Tata",
  MA1: "Mahindra",
  MAK: "Honda",
  MBJ: "Toyota",
  MEE: "Renault",
  MZB: "Kia",
  MEX: "Volkswagen",
  TMB: "Skoda",
  MZ7: "MG",
  MBL: "Hero",
  MD2: "Bajaj",
  ME4: "Honda",
  MD6: "TVS",
};

/** Tenth-character year codes for 2001–2030 (I, O, Q, U, Z and 0 are never used). */
const YEAR = "123456789ABCDEFGHJKLMNPRSTVWXY";

export function decodeVin(raw: string, now = new Date()): { make: string | null; year: number | null } {
  const vin = raw.trim().toUpperCase().replace(/\s/g, "");
  if (vin.length < 10) return { make: null, year: null };
  const make = WMI[vin.slice(0, 3)] ?? null;
  const i = YEAR.indexOf(vin[9]!);
  const year = i >= 0 ? 2001 + i : null;
  // A year code repeats every 30 years; anything after next year belongs to the earlier cycle.
  return { make, year: year && year <= now.getFullYear() + 1 ? year : null };
}
