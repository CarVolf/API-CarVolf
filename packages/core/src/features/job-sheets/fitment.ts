/**
 * Whether a catalogue part can go on a job card for a vehicle of this master model. Parts are linked
 * to models (part_compatibility), not variants, so this is make-and-model fitment. A vehicle typed by
 * hand (no model) sees every part, and so does a part with no fitment recorded (older parts saved
 * before fitment was required), rather than hiding it.
 */
export function partFits(p: { isUniversal: boolean; modelIds: readonly string[] }, modelId: string | null | undefined): boolean {
  if (!modelId || p.isUniversal || p.modelIds.length === 0) return true;
  return p.modelIds.includes(modelId);
}

/** The job card catalogue cut to the parts that fit: the picker list and each service's own parts. */
export function fittingCatalogue<
  P extends { id: string; isUniversal: boolean; modelIds: readonly string[] },
  S extends { parts: readonly { partId: string }[] },
>(options: { parts: P[]; services: S[] }, modelId: string | null | undefined): { parts: P[]; services: S[] } {
  if (!modelId) return options;
  const parts = options.parts.filter((p) => partFits(p, modelId));
  const ok = new Set(parts.map((p) => p.id));
  return { ...options, parts, services: options.services.map((s) => ({ ...s, parts: s.parts.filter((sp) => ok.has(sp.partId)) })) };
}
