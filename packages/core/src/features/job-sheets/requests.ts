/**
 * Work requested (the job's Service Request) is kept one point per line. Each point is a task on
 * the job card and a row with a tick box on the printed card. Leading bullets or numbers are
 * dropped so "1. Brake noise" and "- Brake noise" read the same.
 */
export function requestPoints(complaint: string | null | undefined): string[] {
  return (complaint ?? "")
    .split("\n")
    .map((r) => r.replace(/^\s*(?:[-•*]|\d+[.)])\s*/, "").trim())
    .filter(Boolean)
    .slice(0, 50);
}
