import type {
  ExploreMunicipalityRecord,
  QuantifiedGoal,
  SectorYearEmissions,
} from "./explore-types";
import { findSectorEmissions } from "./explore-alignment";

export type GoalTrackStatus =
  | "on-track"
  | "off-track"
  | "ahead"
  | "too-early"
  | "missing-emissions"
  | "boundary-mismatch"
  | "historic"
  | "not-quantified";

export interface GoalTrackRow {
  goal: QuantifiedGoal;
  status: GoalTrackStatus;
  baselineEmissions: number | null;
  latestEmissions: number | null;
  latestYear: number | null;
  expectedRemainingShare: number | null;
  actualRemainingShare: number | null;
  explanation: string;
}

function totalForYear(
  byYear: Record<string, Record<string, number>>,
  year: number,
): number | null {
  const sectors = byYear[String(year)];
  if (!sectors) return null;
  const total = Object.values(sectors).reduce((s, n) => s + n, 0);
  return total > 0 ? total : null;
}

function closestYearTotal(
  byYear: Record<string, Record<string, number>>,
  target: number,
): { year: number; total: number } | null {
  const years = Object.keys(byYear)
    .map((y) => Number.parseInt(y, 10))
    .filter((y) => Number.isFinite(y))
    .sort((a, b) => Math.abs(a - target) - Math.abs(b - target));
  for (const year of years) {
    const total = totalForYear(byYear, year);
    if (total != null) return { year, total };
  }
  return null;
}

function canScoreAgainstTerritorialTotals(goal: QuantifiedGoal): boolean {
  return goal.scope === "TERRITORIAL" || goal.scope === "NOT_STATED";
}

/**
 * Linear interpolation between baseline and target:
 * remaining share should be 1 - p * elapsed, where p is the stated reduction
 * fraction (e.g. 0.5 for 50%) and elapsed is (latest - baseline) / (target - baseline).
 *
 * Only territorial (or unspecified) REDUCE_BY-% / net-zero-like goals are scored
 * against Unearth/SMHI sector totals. Other boundaries and REACH_LEVEL goals
 * stay listed but unscored.
 */
export function trackGoal(
  goal: QuantifiedGoal,
  emissions: SectorYearEmissions | undefined,
  nowYear: number,
): GoalTrackRow {
  if (goal.historic) {
    return {
      goal,
      status: "historic",
      baselineEmissions: null,
      latestEmissions: null,
      latestYear: null,
      expectedRemainingShare: null,
      actualRemainingShare: null,
      explanation:
        "Marked historic by classifyCommitmentHistoric — a closed outcome / past period, not an active target path.",
    };
  }

  if (
    goal.reductionPercent == null ||
    goal.baselineYear == null ||
    goal.targetYear == null
  ) {
    return {
      goal,
      status: "not-quantified",
      baselineEmissions: null,
      latestEmissions: null,
      latestYear: null,
      expectedRemainingShare: null,
      actualRemainingShare: null,
      explanation:
        "Needs a % reduction path (REDUCE_BY + % or net-zero-like type), baseYear, and climateTargetYear. REACH_LEVEL / incomplete targets are listed but not scored.",
    };
  }

  if (!canScoreAgainstTerritorialTotals(goal)) {
    return {
      goal,
      status: "boundary-mismatch",
      baselineEmissions: null,
      latestEmissions: null,
      latestYear: null,
      expectedRemainingShare: null,
      actualRemainingShare: null,
      explanation: `Emissions boundary is ${goal.scope.replace(/_/g, " ").toLowerCase()} — territorial SMHI totals are the wrong series for this goal.`,
    };
  }

  if (!emissions) {
    return {
      goal,
      status: "missing-emissions",
      baselineEmissions: null,
      latestEmissions: null,
      latestYear: null,
      expectedRemainingShare: null,
      actualRemainingShare: null,
      explanation:
        "No territorial totals to compare against. This check uses Unearth/SMHI sector sums.",
    };
  }

  const baseline = closestYearTotal(emissions.byYear, goal.baselineYear);
  const latest = closestYearTotal(
    emissions.byYear,
    Math.min(nowYear, goal.targetYear),
  );
  if (!baseline || !latest) {
    return {
      goal,
      status: "missing-emissions",
      baselineEmissions: baseline?.total ?? null,
      latestEmissions: latest?.total ?? null,
      latestYear: latest?.year ?? null,
      expectedRemainingShare: null,
      actualRemainingShare: null,
      explanation:
        "Could not find a year with a territorial total near the baseline or latest year.",
    };
  }

  const span = goal.targetYear - goal.baselineYear;
  if (span <= 0) {
    return {
      goal,
      status: "not-quantified",
      baselineEmissions: baseline.total,
      latestEmissions: latest.total,
      latestYear: latest.year,
      expectedRemainingShare: null,
      actualRemainingShare: null,
      explanation: "climateTargetYear must be after baseYear.",
    };
  }

  const elapsed = (latest.year - goal.baselineYear) / span;
  if (elapsed < 0.05) {
    return {
      goal,
      status: "too-early",
      baselineEmissions: baseline.total,
      latestEmissions: latest.total,
      latestYear: latest.year,
      expectedRemainingShare: 1,
      actualRemainingShare: latest.total / baseline.total,
      explanation: `Only ${Math.round(elapsed * 100)}% of the way from ${goal.baselineYear} to ${goal.targetYear} — too early to call.`,
    };
  }

  const reduction = goal.reductionPercent / 100;
  const expectedRemainingShare = Math.max(
    0,
    1 - reduction * Math.min(elapsed, 1),
  );
  const actualRemainingShare = latest.total / baseline.total;
  const delta = actualRemainingShare - expectedRemainingShare;

  let status: GoalTrackStatus = "on-track";
  if (delta > 0.05) status = "off-track";
  else if (delta < -0.05) status = "ahead";

  const enablingNote = goal.enablingTarget
    ? " Enabling target (plan commits to creating conditions, not reaching the outcome directly)."
    : "";

  return {
    goal,
    status,
    baselineEmissions: baseline.total,
    latestEmissions: latest.total,
    latestYear: latest.year,
    expectedRemainingShare,
    actualRemainingShare,
    explanation:
      `Linear path from ${goal.reductionPercent}% reduction ${goal.baselineYear}→${goal.targetYear}. ` +
      `Compared territorial totals ${baseline.year} (${Math.round(baseline.total)}) vs ${latest.year} (${Math.round(latest.total)}). ` +
      `Expected remaining ${(expectedRemainingShare * 100).toFixed(0)}%, actual ${(actualRemainingShare * 100).toFixed(0)}%.` +
      enablingNote,
  };
}

export function trackMunicipalityGoals(
  record: ExploreMunicipalityRecord,
  allEmissions: SectorYearEmissions[],
  nowYear: number,
): GoalTrackRow[] {
  const emissions = findSectorEmissions(allEmissions, record.name);
  return record.goals.map((goal) => trackGoal(goal, emissions, nowYear));
}
