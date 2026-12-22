/** How a typed municipality name relates to the registry's names, for the
 * extractMunicipality approve/correct UI. Approval links a plan to a
 * Municipality by exact name, so a spelling the registry doesn't use
 * ("Falköpings kommun") would create a second, separate municipality.
 *
 * Same normalization as climate-plans-pipeline's
 * makeMunicipalityNameResolver (lib/municipalitySourcePlanMatch.ts). */
export type RegistryNameMatch =
  | { kind: "empty" }
  | { kind: "exact"; name: string }
  /** Same municipality, different spelling: name is the registry's. */
  | { kind: "spelling"; name: string }
  | { kind: "none" };

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

export function matchRegistryName(
  input: string,
  registryNames: readonly string[],
): RegistryNameMatch {
  const typed = input.trim();
  if (!typed) return { kind: "empty" };
  if (registryNames.includes(typed)) return { kind: "exact", name: typed };

  const byNorm = new Map(registryNames.map((n) => [norm(n), n]));
  const n = norm(typed)
    .replace(/^(kommunen|staden)\s+/, "")
    .replace(/\s+(kommun|stad|municipality)$/, "");
  // Exact first: names that really end in s (Borås, Hofors) keep it.
  for (const c of [n, n.endsWith("s") ? n.slice(0, -1) : null]) {
    const hit = c ? byNorm.get(c) : undefined;
    if (hit) return { kind: "spelling", name: hit };
  }
  return { kind: "none" };
}
