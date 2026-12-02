/*
 * Every word in a text field starts with a capital letter as people type
 * ("brake noise from front left" → "Brake Noise From Front Left"). Only first letters change;
 * capitals people type inside a word (GSTIN, AC, iPhone) stay as typed.
 * Skipped where a capital would be wrong: email, password, phone, number, URL and search fields,
 * one-time codes, codes and IDs (monospace fields), fields marked autoCapitalize="none" or "off"
 * (websites, UPI IDs, social usernames), and values that look like a link or an email address.
 */

const SKIP_TYPES = new Set(["email", "password", "url", "tel", "number", "search", "date", "time", "datetime-local", "month", "week", "color", "file", "hidden", "range"]);
const SKIP_MODES = new Set(["email", "url", "tel", "numeric", "decimal", "none"]);
const SKIP_COMPLETE = /\b(email|username|url|one-time-code|cc-|new-password|current-password)/;

export function shouldCapitalize(p: { type?: string; inputMode?: string; autoComplete?: string; autoCapitalize?: string; className?: string; readOnly?: boolean }): boolean {
  if (p.readOnly) return false;
  if (p.type && SKIP_TYPES.has(p.type)) return false;
  if (p.inputMode && SKIP_MODES.has(p.inputMode)) return false;
  if (p.autoCapitalize === "none" || p.autoCapitalize === "off") return false;
  if (p.autoComplete && SKIP_COMPLETE.test(p.autoComplete)) return false;
  if (p.className && /\bfont-mono\b/.test(p.className)) return false;
  return true;
}

/** The text with the first letter of every word upper-cased; links and email addresses unchanged. */
export function capitalizeWords(v: string): string {
  if (!v || /^(https?:|www\.)|@|:\/\//i.test(v)) return v;
  // A word starts at the beginning or after a space, line break, bracket, slash or hyphen.
  return v.replace(/(^|[\s(\[/-])(\p{Ll})/gu, (_, before: string, letter: string) => before + letter.toLocaleUpperCase("en-IN"));
}

/** Upper-case the first letter of every word in place, keeping the caret where it was. */
export function capitalizeFirst(el: HTMLInputElement | HTMLTextAreaElement): void {
  const v = el.value;
  const next = capitalizeWords(v);
  if (next === v) return;
  const start = el.selectionStart;
  const end = el.selectionEnd;
  el.value = next;
  try {
    if (start != null && end != null) el.setSelectionRange(start, end);
  } catch {
    // Some input types don't support selection; the value is still right.
  }
}
