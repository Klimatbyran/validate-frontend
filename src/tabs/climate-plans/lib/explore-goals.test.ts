import { describe, expect, it } from "vitest";
import { trackGoal } from "./explore-goals";
import type { QuantifiedGoal, SectorYearEmissions } from "./explore-types";
import { climateTargetToGoal } from "./explore-plans-api";
import {
  clusterGoalAtlas,
  reductionBandKey,
  type GoalAtlasItem,
} from "./explore-goal-groups";

function goal(partial: Partial<QuantifiedGoal> = {}): QuantifiedGoal {
  return {
    id: "g1",
    description: "Cut emissions 50% by 2030 vs 1990",
    reductionPercent: 50,
    baselineYear: 1990,
    targetYear: 2030,
    scope: "TERRITORIAL",
    sector: "",
    targetType: "ABSOLUTE",
    targetDirection: "REDUCE_BY",
    targetValue: 50,
    targetUnit: "%",
    intensityMetric: null,
    enablingTarget: false,
    historic: false,
    horizon: "NEAR_TERM",
    sourceQuote: "Cut emissions 50% by 2030 vs 1990",
    ...partial,
  };
}

const emissions: SectorYearEmissions = {
  municipalityName: "Umeå",
  byYear: {
    "1990": { Transport: 100, Industry: 100 },
    "2010": { Transport: 80, Industry: 70 },
    "2020": { Transport: 60, Industry: 40 },
  },
};

describe("climateTargetToGoal", () => {
  it("maps REDUCE_BY % and net-zero types to reductionPercent", () => {
    expect(
      climateTargetToGoal({
        id: "1",
        text: "−63% by 2030",
        historic: false,
        enablingTarget: false,
        climateTargetType: "ABSOLUTE",
        targetDirection: "REDUCE_BY",
        targetValue: 63,
        targetUnit: "%",
        intensityMetric: null,
        climateTargetYear: 2030,
        baseYear: 1990,
        baseYearSource: "STATED_FOR_TARGET",
        emissionsBoundary: "TERRITORIAL",
        targetSector: null,
        targetHorizon: "NEAR_TERM",
      }).reductionPercent,
    ).toBe(63);

    expect(
      climateTargetToGoal({
        id: "2",
        text: "Net zero 2045",
        historic: false,
        enablingTarget: true,
        climateTargetType: "NET_ZERO",
        targetDirection: null,
        targetValue: null,
        targetUnit: null,
        intensityMetric: null,
        climateTargetYear: 2045,
        baseYear: 1990,
        baseYearSource: "PLAN_YEAR",
        emissionsBoundary: "TERRITORIAL",
        targetSector: null,
        targetHorizon: "LONG_TERM",
      }).reductionPercent,
    ).toBe(100);
  });
});

describe("trackGoal", () => {
  it("marks historic and boundary-mismatch without scoring", () => {
    expect(trackGoal(goal({ historic: true }), emissions, 2020).status).toBe(
      "historic",
    );
    expect(
      trackGoal(goal({ scope: "MUNICIPAL_ORGANISATION" }), emissions, 2020)
        .status,
    ).toBe("boundary-mismatch");
  });

  it("scores a linear territorial reduction path", () => {
    // 1990 total 200 → 2020 total 100 = 50% remaining.
    // Elapsed 30/40 = 0.75; expected remaining = 1 - 0.5*0.75 = 0.625.
    // Actual 0.5 is >5pp below expected → ahead.
    const row = trackGoal(goal(), emissions, 2020);
    expect(row.status).toBe("ahead");
    expect(row.actualRemainingShare).toBeCloseTo(0.5);
    expect(row.expectedRemainingShare).toBeCloseTo(0.625);
  });

  it("returns not-quantified for REACH_LEVEL style goals", () => {
    expect(
      trackGoal(
        goal({
          reductionPercent: null,
          targetDirection: "REACH_LEVEL",
          targetValue: 1,
          targetUnit: "tCO2e",
        }),
        emissions,
        2020,
      ).status,
    ).toBe("not-quantified");
  });
});

describe("goal atlas grouping", () => {
  it("clusters by emissions boundary", () => {
    const items: GoalAtlasItem[] = [
      {
        id: "a",
        municipalityId: "1",
        municipalityName: "A",
        row: trackGoal(
          goal({ id: "a", scope: "TERRITORIAL" }),
          emissions,
          2020,
        ),
      },
      {
        id: "b",
        municipalityId: "2",
        municipalityName: "B",
        row: trackGoal(
          goal({ id: "b", scope: "CONSUMPTION", reductionPercent: null }),
          emissions,
          2020,
        ),
      },
    ];
    const clusters = clusterGoalAtlas(items, "boundary", 2020);
    expect(clusters.map((c) => c.key)).toEqual(["TERRITORIAL", "CONSUMPTION"]);
    expect(reductionBandKey(100)).toBe("net-zero");
  });
});
