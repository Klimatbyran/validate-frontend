/** How a step's rerun button reruns it (climate-plans-pipeline's
 * POST /plans/:id/rerun/:step):
 * - cascade: this step, then every step after it
 * - single: this step only (noCascade)
 * - markerOnly: only the climate-target marker of classifyCommitmentHistoric.
 *   The stored historic verdicts are kept, and the pipeline never cascades
 *   it: nothing after the step reads the marker's fields. */
export type StepRerunMode = "cascade" | "single" | "markerOnly";

/** The only step whose marker can be rerun on its own. */
export const MARKER_ONLY_STEP = "classifyCommitmentHistoric";

export function supportsMarkerOnlyRerun(step: string): boolean {
  return step === MARKER_ONLY_STEP;
}

export function stepRerunUrl(
  apiUrl: string,
  planId: string,
  step: string,
  mode: StepRerunMode,
): string {
  if (mode === "markerOnly" && !supportsMarkerOnlyRerun(step)) {
    throw new Error(
      `A marker-only rerun is only possible for ${MARKER_ONLY_STEP}`,
    );
  }
  const base = `${apiUrl}/plans/${encodeURIComponent(planId)}/rerun/${encodeURIComponent(step)}`;
  if (mode === "markerOnly") return `${base}?noCascade=true&markerOnly=true`;
  if (mode === "single") return `${base}?noCascade=true`;
  return base;
}
