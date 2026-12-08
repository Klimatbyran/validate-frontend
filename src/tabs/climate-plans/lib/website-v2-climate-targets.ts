/**
 * Headline net-zero and 2030 targets for Website visuals v2.
 * Mirrors climate-plans-pipeline `websiteClimateTargets.ts`.
 */

import type {
  ExploreMunicipalityRecord,
  QuantifiedGoal,
} from "./explore-types";

export interface WebsiteV2NetZeroTarget {
  year: number;
  type: "NET_ZERO" | "CLIMATE_NEUTRAL";
  scope: string;
  enabling: boolean;
  text: string;
}

export interface WebsiteV2Target2030 {
  reductionPercent: number;
  baseYear: number | null;
  scope: string;
  enabling: boolean;
  text: string;
}

/** Direct targets lead; enabling ("create the conditions for") ones are kept apart. */
export interface WebsiteV2ClimateTargets {
  netZero: WebsiteV2NetZeroTarget | null;
  netZeroEnabling: WebsiteV2NetZeroTarget | null;
  by2030: WebsiteV2Target2030 | null;
  by2030Enabling: WebsiteV2Target2030 | null;
}

const SCOPE_RANK: Record<string, number> = {
  TERRITORIAL: 0,
  NOT_STATED: 1,
  CONSUMPTION: 2,
  MUNICIPAL_ORGANISATION: 3,
};

function scopeRank(scope: string): number {
  return SCOPE_RANK[scope] ?? SCOPE_RANK.NOT_STATED!;
}

/** Whole-area, current targets only (no sector-specific or historic ones). */
function isHeadline(goal: QuantifiedGoal): boolean {
  return !goal.historic && goal.sector.trim() === "";
}

function pickBest<T extends QuantifiedGoal>(
  goals: T[],
  tieBreak: (a: T, b: T) => number,
): T | null {
  return (
    [...goals].sort(
      (a, b) =>
        scopeRank(a.scope) - scopeRank(b.scope) ||
        tieBreak(a, b) ||
        a.sourceQuote.localeCompare(b.sourceQuote, "sv"),
    )[0] ?? null
  );
}

export function pickNetZeroTarget(
  goals: QuantifiedGoal[],
): WebsiteV2NetZeroTarget | null {
  const candidates = goals.filter(
    (g) =>
      isHeadline(g) &&
      (g.targetType === "NET_ZERO" || g.targetType === "CLIMATE_NEUTRAL") &&
      g.targetYear != null,
  );
  const best = pickBest(candidates, (a, b) => a.targetYear! - b.targetYear!);
  if (!best) return null;
  return {
    year: best.targetYear!,
    type: best.targetType as WebsiteV2NetZeroTarget["type"],
    scope: best.scope,
    enabling: best.enablingTarget,
    text: best.sourceQuote,
  };
}

export function pickTarget2030(
  goals: QuantifiedGoal[],
): WebsiteV2Target2030 | null {
  const candidates = goals.filter(
    (g) =>
      isHeadline(g) &&
      g.targetYear === 2030 &&
      g.targetDirection === "REDUCE_BY" &&
      g.targetValue != null &&
      g.targetValue > 0 &&
      g.targetUnit?.trim() === "%" &&
      g.targetType !== "INTENSITY",
  );
  const best = pickBest(candidates, (a, b) => b.targetValue! - a.targetValue!);
  if (!best) return null;
  return {
    reductionPercent: best.targetValue!,
    baseYear: best.baselineYear,
    scope: best.scope,
    enabling: best.enablingTarget,
    text: best.sourceQuote,
  };
}

/** Null when the plan has not been climate-target classified yet. */
export function pickWebsiteV2ClimateTargets(
  record: Pick<ExploreMunicipalityRecord, "climateTargetCount" | "goals">,
): WebsiteV2ClimateTargets | null {
  if (record.climateTargetCount == null) return null;
  const direct = record.goals.filter((g) => !g.enablingTarget);
  const enabling = record.goals.filter((g) => g.enablingTarget);
  return {
    netZero: pickNetZeroTarget(direct),
    netZeroEnabling: pickNetZeroTarget(enabling),
    by2030: pickTarget2030(direct),
    by2030Enabling: pickTarget2030(enabling),
  };
}
