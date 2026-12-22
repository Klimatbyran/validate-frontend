import { describe, expect, it } from "vitest";
import type { QuantifiedGoal } from "./explore-types";
import { pickWebsiteV2ClimateTargets } from "./website-v2-climate-targets";

function goal(partial: Partial<QuantifiedGoal>): QuantifiedGoal {
  return {
    id: "g",
    description: "target",
    reductionPercent: null,
    baselineYear: null,
    targetYear: null,
    scope: "TERRITORIAL",
    sector: "",
    targetType: "ABSOLUTE",
    targetDirection: null,
    targetValue: null,
    targetUnit: null,
    intensityMetric: null,
    enablingTarget: false,
    historic: false,
    horizon: null,
    sourceQuote: "quote",
    ...partial,
  };
}

const reduce2030 = (value: number, extra: Partial<QuantifiedGoal> = {}) =>
  goal({
    targetYear: 2030,
    targetDirection: "REDUCE_BY",
    targetValue: value,
    targetUnit: "%",
    ...extra,
  });

describe("pickWebsiteV2ClimateTargets", () => {
  it("returns null when targets have not been classified", () => {
    expect(
      pickWebsiteV2ClimateTargets({ climateTargetCount: null, goals: [] }),
    ).toBeNull();
  });

  it("returns empty targets when classified but none found", () => {
    expect(
      pickWebsiteV2ClimateTargets({ climateTargetCount: 0, goals: [] }),
    ).toEqual({
      netZero: null,
      netZeroEnabling: null,
      by2030: null,
      by2030Enabling: null,
    });
  });

  it("prefers territorial net zero, then the earliest year", () => {
    const targets = pickWebsiteV2ClimateTargets({
      climateTargetCount: 5,
      goals: [
        goal({
          targetType: "NET_ZERO",
          targetYear: 2030,
          scope: "MUNICIPAL_ORGANISATION",
        }),
        goal({ targetType: "CLIMATE_NEUTRAL", targetYear: 2045 }),
        goal({ targetType: "NET_ZERO", targetYear: 2040 }),
        goal({ targetType: "FOSSIL_FREE", targetYear: 2025 }),
        goal({ targetType: "NET_ZERO", targetYear: 2035, sector: "Transport" }),
        goal({ targetType: "NET_ZERO", targetYear: 2020, historic: true }),
      ],
    });
    expect(targets?.netZero).toMatchObject({ year: 2040, type: "NET_ZERO" });
  });

  it("picks a whole-area 2030 % cut, territorial first, then the largest", () => {
    const targets = pickWebsiteV2ClimateTargets({
      climateTargetCount: 5,
      goals: [
        reduce2030(80, { scope: "MUNICIPAL_ORGANISATION" }),
        reduce2030(50, { baselineYear: 1990 }),
        reduce2030(63, { baselineYear: 1990 }),
        reduce2030(90, { sector: "Transport" }),
        reduce2030(40, { targetType: "INTENSITY" }),
        reduce2030(5, { targetUnit: "kt" }),
      ],
    });
    expect(targets?.by2030).toMatchObject({
      reductionPercent: 63,
      baseYear: 1990,
      scope: "TERRITORIAL",
    });
  });

  it("keeps enabling targets apart from direct ones", () => {
    const targets = pickWebsiteV2ClimateTargets({
      climateTargetCount: 3,
      goals: [
        goal({
          targetType: "CLIMATE_NEUTRAL",
          targetYear: 2040,
          scope: "CONSUMPTION",
          enablingTarget: true,
          sourceQuote: "enabling",
        }),
        goal({
          targetType: "CLIMATE_NEUTRAL",
          targetYear: 2045,
          sourceQuote: "direct",
        }),
        reduce2030(50, { enablingTarget: true }),
      ],
    });
    expect(targets?.netZero).toMatchObject({ year: 2045, enabling: false });
    expect(targets?.netZeroEnabling).toMatchObject({
      year: 2040,
      enabling: true,
      scope: "CONSUMPTION",
    });
    expect(targets?.by2030).toBeNull();
    expect(targets?.by2030Enabling?.reductionPercent).toBe(50);
  });

  it("accepts a padded % unit for the 2030 target", () => {
    const targets = pickWebsiteV2ClimateTargets({
      climateTargetCount: 1,
      goals: [reduce2030(55, { targetUnit: " % " })],
    });
    expect(targets?.by2030?.reductionPercent).toBe(55);
  });

  it("skips a 2030 reduction without an explicit % unit", () => {
    const targets = pickWebsiteV2ClimateTargets({
      climateTargetCount: 1,
      goals: [reduce2030(55, { targetUnit: null })],
    });
    expect(targets?.by2030).toBeNull();
  });
});
