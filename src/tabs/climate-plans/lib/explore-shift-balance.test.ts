import { describe, expect, it } from "vitest";
import type { ExploreMunicipalityRecord } from "./explore-types";
import type { Measure } from "./measures-types";
import {
  ACTIVITY_SHIFT_TYPES,
  buildActivityShiftBalanceModel,
  filterRecordsForShiftBalance,
  hexagonPolygonPoints,
  listShiftBalancePlaces,
  normalizeActivityShiftType,
} from "./explore-shift-balance";

function shift(
  type: string,
  from = "car",
  to = "bus",
): Measure["activity_shifts"][number] {
  return {
    activity: "mobility",
    shift_from: from,
    shift_to: to,
    need: "mobility",
    type,
    type_reasoning: "",
    score: 5,
    reasoning: "",
    transition_element_matches: [],
    transition_element_candidates: [],
  };
}

function measure(...types: string[]): Measure {
  return {
    measure_text: `Measure ${types.join("+")}`,
    activity: "mobility",
    activity_shift_score: 5,
    activity_shifts: types.map((type) => shift(type)),
    intervention_who: "municipality",
    intervention_when: "2027",
    intervention_what: "fleet",
    intervention_how: "procurement",
    intervention_score: 5,
    intervention_reasoning: "",
    intervention_type: "direct",
  };
}

function record(
  partial: Partial<ExploreMunicipalityRecord> &
    Pick<ExploreMunicipalityRecord, "id" | "name" | "measures">,
): ExploreMunicipalityRecord {
  return {
    regionName: "Jönköping",
    commitmentCount: 0,
    commitmentSource: "pipeline-commitments",
    climateRelevantCommitmentCount: null,
    climateCommitmentGroupCount: null,
    adaptationCommitmentCount: null,
    ownCommitmentCount: null,
    companionReferenceCount: null,
    climateTargetCount: null,
    quantifiedClimateTargetCount: null,
    markdownChars: null,
    tefHits: [],
    goals: [],
    documentTitle: null,
    adoptedYear: null,
    sourceUrl: null,
    county: "Jönköpings län",
    dataSources: ["pipeline-measures"],
    ...partial,
  };
}

describe("normalizeActivityShiftType", () => {
  it("accepts spaced labels and Prisma enum names", () => {
    expect(normalizeActivityShiftType("Type Shift")).toBe("Type Shift");
    expect(normalizeActivityShiftType("ResourceShift")).toBe("Resource Shift");
    expect(normalizeActivityShiftType("Work Efficiency Shift")).toBe(
      "Work Efficiency Shift",
    );
    expect(normalizeActivityShiftType("none")).toBeNull();
  });
});

describe("buildActivityShiftBalanceModel", () => {
  it("counts typed shifts and scales spokes relative to the dominant type", () => {
    const model = buildActivityShiftBalanceModel([
      record({
        id: "a",
        name: "Nässjö",
        measures: [
          measure("Type Shift", "Type Shift", "Resource Shift"),
          measure("Carbon Shift"),
        ],
      }),
    ]);
    expect(model.totalShifts).toBe(4);
    expect(model.measureCount).toBe(2);
    expect(model.axes).toHaveLength(6);
    const typeAxis = model.axes.find((a) => a.id === "Type Shift");
    const resourceAxis = model.axes.find((a) => a.id === "Resource Shift");
    expect(typeAxis?.count).toBe(2);
    expect(typeAxis?.strength).toBe(1);
    expect(resourceAxis?.count).toBe(1);
    expect(resourceAxis?.strength).toBeCloseTo(0.5);
    expect(model.hasAnyStrength).toBe(true);
  });

  it("keeps all six axes even when empty", () => {
    const model = buildActivityShiftBalanceModel([]);
    expect(model.axes.map((a) => a.id)).toEqual([...ACTIVITY_SHIFT_TYPES]);
    expect(model.hasAnyStrength).toBe(false);
    expect(
      hexagonPolygonPoints(model.axes.map((a) => a.strength)).split(" "),
    ).toHaveLength(6);
  });
});

describe("shift balance scope filters", () => {
  const records = [
    record({
      id: "1",
      name: "Nässjö",
      regionName: "Jönköping",
      measures: [measure("Type Shift")],
    }),
    record({
      id: "2",
      name: "Umeå",
      regionName: "Västerbotten",
      county: "Västerbottens län",
      measures: [measure("Resource Shift")],
    }),
  ];

  it("filters by municipality and region", () => {
    expect(
      filterRecordsForShiftBalance(records, "municipality", "Nässjö"),
    ).toHaveLength(1);
    expect(
      filterRecordsForShiftBalance(records, "region", "Västerbotten"),
    ).toHaveLength(1);
    expect(listShiftBalancePlaces(records, "municipality")).toEqual([
      "Nässjö",
      "Umeå",
    ]);
    expect(listShiftBalancePlaces(records, "region")).toEqual([
      "Jönköping",
      "Västerbotten",
    ]);
  });
});
