import { describe, expect, it } from "vitest";
import {
  buildTefFrameworkCells,
  cellMetricValue,
  filterHitsByScope,
  groupCellsBySector,
  listScopePlaces,
  parseTefIndex,
  recordHasTefFrameworkSignal,
  sectorIdFromIndex,
  tefTitleFromShortLabel,
  type TefHitWithPlace,
} from "./tef-framework";
import type { ExploreMunicipalityRecord } from "./explore-types";

function hit(
  partial: Partial<TefHitWithPlace> &
    Pick<TefHitWithPlace, "stableId" | "shortLabel" | "municipalityName">,
): TefHitWithPlace {
  return {
    sectorPath: "Transport > Mobility > Road > Light Duty Vehicles",
    group: "Transport",
    confidence: "high",
    measureText: "example measure",
    description: "Shift passenger trips from car to rail.",
    source: "official",
    shiftFrom: "car",
    shiftTo: "train",
    need: "mobility",
    shiftScore: 4,
    interventionWho: "municipality",
    interventionWhat: "bus",
    interventionHow: "procurement",
    interventionScore: 5,
    municipalityId: partial.municipalityName.toLowerCase(),
    regionName: "Jönköping",
    ...partial,
  };
}

describe("TEF index parsing", () => {
  it("pulls the catalogue index and title from short_label", () => {
    expect(parseTefIndex("T-1A1a-TE-6 - Shift from car to railway")).toBe(
      "T-1A1a-TE-6",
    );
    expect(
      tefTitleFromShortLabel("T-1A1a-TE-6 - Shift from car to railway"),
    ).toBe("Shift from car to railway");
    expect(sectorIdFromIndex("T-4B1b-TE-1")).toBe("buildings");
    expect(sectorIdFromIndex("T-6A1-TE-2")).toBe("waste");
    expect(parseTefIndex("STE-002 - Biogas production")).toBe("STE-002");
  });
});

describe("TEF framework aggregation", () => {
  it("filters by municipality and region scope", () => {
    const hits = [
      hit({
        stableId: "a",
        shortLabel: "T-1A1a-TE-1 - Electric cars",
        municipalityName: "Nässjö",
        regionName: "Jönköping",
      }),
      hit({
        stableId: "b",
        shortLabel: "T-4B1b-TE-1 - District heating",
        municipalityName: "Alingsås",
        regionName: "Västra Götaland",
        group: "Buildings",
        sectorPath: "Buildings > Non Residential > Hvac",
      }),
    ];
    expect(filterHitsByScope(hits, "municipality", "Nässjö")).toHaveLength(1);
    expect(filterHitsByScope(hits, "region", "Jönköping")).toHaveLength(1);
    expect(filterHitsByScope(hits, "all", null)).toHaveLength(2);
    expect(filterHitsByScope(hits, "municipality", null)).toHaveLength(0);
  });

  it("builds sector columns with measure and strength metrics", () => {
    const hits = [
      hit({
        stableId: "rail",
        shortLabel: "T-1A1a-TE-6 - Shift from car to railway",
        municipalityName: "Nässjö",
        confidence: "high",
      }),
      hit({
        stableId: "rail",
        shortLabel: "T-1A1a-TE-6 - Shift from car to railway",
        municipalityName: "Jönköping",
        confidence: "mid",
      }),
      hit({
        stableId: "waste",
        shortLabel: "T-6A1-TE-1 - Shift to recycling of solid waste",
        municipalityName: "Nässjö",
        group: "Waste",
        sectorPath: "Waste > Solids > Solid Waste Disposal",
        confidence: "high",
      }),
    ];
    const cells = buildTefFrameworkCells(hits);
    expect(cells).toHaveLength(2);
    const rail = cells.find((c) => c.stableId === "rail");
    expect(rail?.hitCount).toBe(2);
    expect(rail?.municipalityCount).toBe(2);
    expect(rail?.sectorId).toBe("transport");
    expect(cellMetricValue(rail!, "hits")).toBe(2);
    expect(cellMetricValue(rail!, "strength")).toBeCloseTo((3 + 2) / 6);

    const columns = groupCellsBySector(cells);
    expect(columns.find((c) => c.sectorId === "transport")?.cells).toHaveLength(
      1,
    );
    expect(columns.find((c) => c.sectorId === "waste")?.cells).toHaveLength(1);
    expect(columns.find((c) => c.sectorId === "industry")?.cells).toHaveLength(
      0,
    );
  });

  it("counts one measure when several activity shifts match the same TEF", () => {
    const hits = [
      hit({
        stableId: "walk",
        shortLabel: "T-1A2a-TE-1 - Active travel",
        municipalityName: "Umeå",
        measureText: "Favor walking and cycling",
        shiftTo: "walking",
        confidence: "high",
      }),
      hit({
        stableId: "walk",
        shortLabel: "T-1A2a-TE-1 - Active travel",
        municipalityName: "Umeå",
        measureText: "Favor walking and cycling",
        shiftTo: "cycling",
        confidence: "mid",
      }),
    ];
    const cell = buildTefFrameworkCells(hits)[0];
    expect(cell?.hitCount).toBe(1);
    expect(cell?.hits).toHaveLength(2);
    expect(cell?.weightedStrength).toBe(1);
  });
});

describe("listScopePlaces", () => {
  it("includes municipalities with gate-domain data but no TEF hits", () => {
    const records: ExploreMunicipalityRecord[] = [
      {
        id: "gate-only",
        name: "Vaggeryd",
        regionName: "Jönköping",
        measures: [
          {
            measure_text: "waste sorting",
            activity: "waste",
            activity_shift_score: 3,
            activity_shifts: [
              {
                activity: "waste",
                shift_from: "landfill",
                shift_to: "recycling",
                need: "materials",
                type: "Type Shift",
                type_reasoning: "",
                score: 3,
                reasoning: "",
                transition_element_matches: [],
                transition_element_candidates: [],
                transition_element_gate_domain: "Waste",
              },
            ],
            intervention_who: "none",
            intervention_when: "none",
            intervention_what: "none",
            intervention_how: "none",
            intervention_score: 1,
            intervention_reasoning: "",
            intervention_type: "none",
          },
        ],
        commitmentCount: 0,
        commitmentSource: "measures-as-proxy",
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
        county: null,
        dataSources: [],
      },
    ];
    expect(recordHasTefFrameworkSignal(records[0]!)).toBe(true);
    expect(listScopePlaces(records, "municipality")).toEqual(["Vaggeryd"]);
    expect(listScopePlaces(records, "region")).toEqual(["Jönköping"]);
  });
});

describe("sector for extended and shadow TEFs", () => {
  const unclassified = {
    sectorPath: "Shadow Proposals > Unclassified",
    group: "Shadow Proposals",
  };

  it("places an unclassified extended TEF by its most common gate domain", () => {
    const cells = buildTefFrameworkCells([
      hit({
        ...unclassified,
        stableId: "shadow_reuse",
        shortLabel: "STE-033 - Reuse of existing products",
        municipalityName: "Alingsås",
        source: "proposed",
        gateDomain: "Waste",
      }),
      hit({
        ...unclassified,
        stableId: "shadow_reuse",
        shortLabel: "STE-033 - Reuse of existing products",
        municipalityName: "Borås",
        measureText: "another measure",
        source: "proposed",
        gateDomain: "Waste",
      }),
      hit({
        ...unclassified,
        stableId: "shadow_reuse",
        shortLabel: "STE-033 - Reuse of existing products",
        municipalityName: "Mölndal",
        measureText: "third measure",
        source: "proposed",
        gateDomain: "Industry",
      }),
    ]);
    expect(cells[0].sectorId).toBe("waste");
    expect(cells[0].sectorLabel).toBe("Waste");
    expect(cells[0].sectorFromGateDomain).toBe(true);
  });

  it("places a shadow TEF by gate domain and keeps catalogue sectors as they are", () => {
    const cells = buildTefFrameworkCells([
      hit({
        ...unclassified,
        stableId: "runtime-shadow:abc",
        shortLabel: "Shared cargo bikes",
        municipalityName: "Lund",
        source: "runtime-shadow",
        gateDomain: "Transport",
      }),
      hit({
        stableId: "biogas",
        shortLabel: "STE-002 - Biogas production",
        sectorPath: "Energy > Energy Supply > Biogas",
        group: "Energy",
        municipalityName: "Lund",
        source: "proposed",
        gateDomain: "Waste",
      }),
    ]);
    const shadow = cells.find((c) => c.stableId === "runtime-shadow:abc")!;
    const biogas = cells.find((c) => c.stableId === "biogas")!;
    expect(shadow.sectorId).toBe("transport");
    expect(shadow.sectorFromGateDomain).toBe(true);
    expect(biogas.sectorId).toBe("energy");
    expect(biogas.sectorFromGateDomain).toBe(false);
  });

  it("leaves a TEF in Other when no shift has a gate domain", () => {
    const cells = buildTefFrameworkCells([
      hit({
        ...unclassified,
        stableId: "shadow_food",
        shortLabel: "STE-011 - Provision of locally produced food",
        municipalityName: "Lund",
        source: "proposed",
        gateDomain: null,
      }),
    ]);
    expect(cells[0].sectorId).toBe("other");
    expect(cells[0].sectorFromGateDomain).toBe(false);
  });
});
