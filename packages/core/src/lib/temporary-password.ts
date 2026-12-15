import { randomInt } from "node:crypto";

// No 0/O, 1/l/I: the password is often read out over the phone or typed from a WhatsApp message.
const LOWER = "abcdefghjkmnpqrstuvwxyz";
const UPPER = "ABCDEFGHJKMNPQRSTUVWXYZ";
const DIGITS = "23456789";
const ALL = LOWER + UPPER + DIGITS;

/**
 * A one-time password CarVolf hands to a person: three groups of four ("Kp7m-Xq4r-Tz9w"),
 * about 71 bits from a CSPRNG, with at least one lower-case letter, capital and digit.
 */
export function temporaryPassword(): string {
  for (;;) {
    const chars = Array.from({ length: 12 }, () => ALL[randomInt(ALL.length)]!);
    const s = chars.join("");
    if (/[a-z]/.test(s) && /[A-Z]/.test(s) && /[2-9]/.test(s)) return `${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8)}`;
  }
}
