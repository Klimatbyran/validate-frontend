import { describe, expect, it } from "vitest";
import {
  browseMeasures,
  exactTefHits,
  uniqueMeasureCount,
  computeEmissionsCoverage,
  groupMeasuresByShiftCategory,
} from "./website-v2-kpis";
import type {
  ExploreMunicipalityRecord,
  SectorYearEmissions,
  TefHit,
} from "./explore-types";
import type { ActivityShift, Measure } from "./measures-types";
import { computeActionConcreteness } from "./action-concreteness-score";
import { computeEmissionFocusGap } from "./website-kpis";

function measure(text: string): Measure {
  return {
    measure_text: text,
    activity: "transport",
    activity_shift_score: 4,
    activity_shifts: [],
    intervention_who: "municipality",
    intervention_when: "2027",
    intervention_what: "fleet",
    intervention_how: "procurement",
    intervention_score: 5,
    intervention_reasoning: "",
    intervention_type: "direct",
  };
}

function hit(
  partial: Partial<TefHit> & Pick<TefHit, "stableId" | "explicit">,
): TefHit {
  return {
    shortLabel: "T-1A1b-TE-1 - Electric buses",
    sectorPath: "Transport",
    group: "Transport",
    confidence: "high",
    measureText: "Buy buses",
    description: "",
    source: "official",
    shiftFrom: "",
    shiftTo: "",
    need: "",
    shiftScore: 0,
    interventionWho: "",
    interventionWhat: "",
    interventionHow: "",
    interventionScore: 0,
    ...partial,
  };
}

function record(
  partial: Partial<ExploreMunicipalityRecord>,
): ExploreMunicipalityRecord {
  return {
    id: "x",
    name: "Test",
    regionName: null,
    measures: [],
    commitmentCount: 0,
    commitmentSource: "pipeline-commitments",
    climateRelevantCommitmentCount: 0,
    climateCommitmentGroupCount: 2,
    adaptationCommitmentCount: 0,
    ownCommitmentCount: 0,
    companionReferenceCount: 0,
    climateTargetCount: null,
    quantifiedClimateTargetCount: null,
    markdownChars: null,
    tefHits: [],
    goals: [],
    documentTitle: null,
    adoptedYear: null,
    sourceUrl: null,
    county: null,
    dataSources: ["pipeline-measures"],
    ...partial,
  };
}

describe("website v2 kpis", () => {
  it("counts pipeline measures as unique measures", () => {
    expect(
      uniqueMeasureCount(record({ measures: [measure("a"), measure("b")] })),
    ).toBe(2);
  });

  it("keeps only explicit official/proposed TEFs", () => {
    const hits = exactTefHits(
      record({
        measures: [measure("Buy buses")],
        tefHits: [
          hit({ stableId: "1", explicit: true, source: "official" }),
          hit({
            stableId: "2",
            explicit: true,
            source: "proposed",
            shortLabel: "STE-12 - New mobility hub",
          }),
          hit({ stableId: "3", explicit: false, source: "official" }),
          hit({
            stableId: "runtime-shadow:abc",
            explicit: true,
            source: "runtime-shadow",
          }),
        ],
      }),
    );
    expect(hits.map((h) => h.stableId).sort()).toEqual(["1", "2"]);
  });

  describe("computeEmissionsCoverage", () => {
    const shift = (
      from: string,
      to: string,
      domain: string,
    ): ActivityShift => ({
      activity: "",
      shift_from: from,
      shift_to: to,
      need: "",
      type: "Type Shift",
      type_reasoning: "",
      score: 0,
      reasoning: "",
      transition_element_matches: [],
      transition_element_candidates: [],
      transition_element_gate_domain: domain,
    });
    const withShifts = (
      text: string,
      shifts: ActivityShift[],
      specific = true,
    ): Measure => ({
      ...measure(text),
      activity_shifts: shifts,
      ...(specific
        ? {}
        : { intervention_what: "none", intervention_how: "none" }),
    });
    const emissions: SectorYearEmissions[] = [
      {
        municipalityName: "Test",
        byYear: {
          "2024": {
            Transporter: 60,
            "Utrikes transporter": 40,
            "El och fjärrvärme": 30,
            Industri: 10,
            Arbetsmaskiner: 15,
            "Produktanvändning (inkl. lösningsmedel)": 10,
          },
        },
      },
    ];
    const coverageFor = (measures: Measure[], data = emissions) => {
      const r = record({ measures });
      return computeEmissionsCoverage(
        r,
        computeEmissionFocusGap(r, data),
        computeActionConcreteness(r),
      );
    };

    it("covers a sector with 2 specific shifts and excludes international transport", () => {
      const result = coverageFor([
        withShifts("Bus lanes", [shift("car", "bus", "Transport")]),
        withShifts("Cycle paths", [shift("car", "bike", "Transport")]),
        withShifts("Heat pumps", [shift("oil", "heat pump", "Energy")]),
      ]);
      const transport = result.rows.find((r) => r.sectorId === "transport");
      expect(transport).toMatchObject({ specificShiftCount: 2, covered: true });
      expect(result.rows.find((r) => r.sectorId === "energy")).toMatchObject({
        specificShiftCount: 1,
        covered: false,
      });
      // 60 / (60 + 30 + 10); Utrikes transporter is left out.
      expect(result.coverage).toBeCloseTo(0.6);
      // (15 + 10) / (100 + 15 + 10): machinery and product use, not counted.
      expect(result.uncountedShare).toBeCloseTo(0.2);
    });

    it("does not count vague shifts or repeats of the same shift", () => {
      const result = coverageFor([
        withShifts("Bus lanes", [shift("car", "bus", "Transport")]),
        withShifts("More buses", [shift("Car ", "bus", "Transport")]),
        withShifts(
          "Work on cycling",
          [shift("car", "bike", "Transport")],
          false,
        ),
      ]);
      expect(
        result.rows.find((r) => r.sectorId === "transport")?.specificShiftCount,
      ).toBe(1);
      expect(result.coverage).toBe(0);
    });

    it("is null without emissions or sector-tagged actions", () => {
      expect(
        coverageFor(
          [withShifts("Bus lanes", [shift("car", "bus", "Transport")])],
          [],
        ).coverage,
      ).toBeNull();
      expect(coverageFor([measure("Untagged")]).coverage).toBeNull();
    });
  });

  it("groups browse rows by shift category, in Type Balance order", () => {
    const rows = browseMeasures(
      record({
        measures: [
          {
            ...measure("Buy buses"),
            activity_shifts: [
              {
                activity: "mobility",
                shift_from: "diesel bus",
                shift_to: "electric bus",
                need: "mobility",
                type: "Type Shift",
                type_reasoning: "",
                score: 5,
                reasoning: "",
                transition_element_matches: [],
                transition_element_candidates: [],
                transition_element_gate_domain: "Transport",
              },
            ],
          },
          {
            ...measure("Campaign"),
            activity_shifts: [
              {
                activity: "mobility",
                shift_from: "car",
                shift_to: "bus",
                need: "mobility",
                type: "Utilisation Shift",
                type_reasoning: "",
                score: 4,
                reasoning: "",
                transition_element_matches: [],
                transition_element_candidates: [],
                transition_element_gate_domain: "Transport",
              },
            ],
          },
          {
            ...measure("More bus work"),
            activity_shifts: [
              {
                activity: "mobility",
                shift_from: "diesel bus",
                shift_to: "biogas bus",
                need: "mobility",
                type: "ResourceShift",
                type_reasoning: "",
                score: 4,
                reasoning: "",
                transition_element_matches: [],
                transition_element_candidates: [],
                transition_element_gate_domain: "Transport",
              },
            ],
          },
          { ...measure("Plan more"), activity_shifts: [] },
        ],
      }),
    );
    expect(rows.map((r) => r.shiftCategories)).toEqual([
      ["Type Shift"],
      ["Utilisation Shift"],
      ["Resource Shift"],
      [],
    ]);
    const groups = groupMeasuresByShiftCategory(rows);
    expect(groups.map((g) => g.label)).toEqual([
      "Type Shift",
      "Resource Shift",
      "Utilisation Shift",
      "No shift category",
    ]);
    expect(groups[0]?.rows.map((r) => r.measure.measure_text)).toEqual([
      "Buy buses",
    ]);
  });
});
