/**
 * Tiny local-only fixture for Website visuals v2 when APIs are unreachable.
 * Enable with `?view=website-v2&demo=1`.
 *
 * Activity shifts carry the same TEF matches as `tefHits` so emissions-coverage /
 * gap maths (which read `activity_shifts`) stay consistent with the catalogue.
 */

import type {
  ExploreMunicipalityRecord,
  QuantifiedGoal,
  SectorYearEmissions,
  TefHit,
} from "./explore-types";
import type { ActivityShift, Measure } from "./measures-types";

function shiftFromHit(h: TefHit): ActivityShift {
  return {
    activity: "demo",
    shift_from: h.shiftFrom || "from",
    shift_to: h.shiftTo || "to",
    need: h.need || "need",
    type: "Type Shift",
    type_reasoning: "",
    score: h.shiftScore || 5,
    reasoning: "",
    transition_element_gate_domain: h.group,
    transition_element_matches: [
      {
        stable_id: h.stableId,
        short_label: h.shortLabel,
        description: h.description || "",
        sector_path: h.sectorPath,
        match_confidence: (h.confidence as "high" | "mid" | "low") || "high",
        explicit: h.explicit,
      },
    ],
    transition_element_candidates: [],
  };
}

function measure(
  partial: Partial<Measure> & Pick<Measure, "measure_text">,
  hits: TefHit[] = [],
): Measure {
  const text = partial.measure_text;
  const mine = hits.filter((h) => (h.measureText ?? "").trim() === text.trim());
  const { activity_shifts: callerShifts, ...rest } = partial;
  return {
    activity: "transport",
    activity_shift_score: 4,
    intervention_who: "none",
    intervention_when: "none",
    intervention_what: "none",
    intervention_how: "none",
    intervention_score: 3,
    intervention_reasoning: "",
    intervention_type: "direct",
    ...rest,
    activity_shifts:
      callerShifts && callerShifts.length > 0
        ? callerShifts
        : mine.map(shiftFromHit),
  };
}

function hit(
  partial: Partial<TefHit> &
    Pick<TefHit, "stableId" | "measureText" | "explicit" | "shortLabel">,
): TefHit {
  return {
    sectorPath: "Transport > Mobility",
    group: "Transport",
    confidence: "high",
    description: "",
    source: "official",
    shiftFrom: "diesel",
    shiftTo: "ev",
    need: "mobility",
    shiftScore: 5,
    interventionWho: "",
    interventionWhat: "",
    interventionHow: "",
    interventionScore: 0,
    ...partial,
  };
}

function goal(
  partial: Partial<QuantifiedGoal> & Pick<QuantifiedGoal, "id" | "description">,
): QuantifiedGoal {
  return {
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
    sourceQuote: partial.description,
    ...partial,
  };
}

function muni(
  name: string,
  measures: Measure[],
  tefHits: TefHit[],
  /** Null = targets not classified yet. */
  goals: QuantifiedGoal[] | null = null,
): ExploreMunicipalityRecord {
  return {
    id: name.toLowerCase(),
    name,
    regionName: "Västerbotten",
    measures,
    commitmentCount: measures.length + 4,
    commitmentSource: "pipeline-commitments",
    climateRelevantCommitmentCount: measures.length + 2,
    climateCommitmentGroupCount: measures.length,
    adaptationCommitmentCount: 0,
    ownCommitmentCount: measures.length,
    companionReferenceCount: 1,
    climateTargetCount: goals?.length ?? null,
    quantifiedClimateTargetCount: goals?.length ?? null,
    markdownChars: 12000,
    tefHits,
    goals: goals ?? [],
    documentTitle: `Klimatplan ${name}`,
    adoptedYear: 2021,
    sourceUrl: null,
    county: "Västerbottens län",
    dataSources: [
      "pipeline-measures",
      "pipeline-commitments",
      "unearth-sector-emissions",
    ],
  };
}

const umeaHits: TefHit[] = [
  hit({
    stableId: "bus",
    measureText: "Buy electric buses for the city fleet",
    explicit: true,
    shortLabel: "T-1A1b-TE-1 - Electric buses",
  }),
  hit({
    stableId: "travel",
    measureText: "Promote sustainable travel",
    explicit: false,
    shortLabel: "T-1A2a-TE-3 - Modal shift campaigns",
  }),
  hit({
    stableId: "heat",
    measureText: "Build a district heating connection in Tomtebo",
    explicit: true,
    shortLabel: "T-5A1a-TE-2 - District heating expansion",
    group: "Energy",
    sectorPath: "Energy > Heat",
    source: "official",
  }),
  hit({
    stableId: "ste-demo",
    measureText: "Build a district heating connection in Tomtebo",
    explicit: true,
    shortLabel: "STE-42 - Low-temperature heat networks",
    group: "Energy",
    sectorPath: "Shadow Proposals > Heat",
    source: "proposed",
  }),
];

const skellefteaHits: TefHit[] = [
  hit({
    stableId: "battery",
    measureText: "Investigate battery storage at industrial sites",
    explicit: false,
    shortLabel: "T-5A3a-TE-1 - Grid-scale storage",
    group: "Energy",
    sectorPath: "Energy > Storage",
  }),
  hit({
    stableId: "trans",
    measureText: "Reduce transport emissions",
    explicit: false,
    shortLabel: "T-1A1a-TE-2 - Fossil-free vehicle fleets",
  }),
];

export const WEBSITE_V2_DEMO_RECORDS: ExploreMunicipalityRecord[] = [
  muni(
    "Umeå",
    [
      measure(
        {
          measure_text: "Buy electric buses for the city fleet",
          intervention_who: "Tekniska nämnden",
          intervention_what: "Replace diesel buses with electric",
          intervention_when: "2027",
          intervention_how: "Public procurement",
        },
        umeaHits,
      ),
      measure(
        {
          measure_text: "Promote sustainable travel",
          intervention_who: "municipality",
          intervention_what: "campaign",
          intervention_when: "none",
          intervention_how: "none",
        },
        umeaHits,
      ),
      measure(
        {
          measure_text: "Build a district heating connection in Tomtebo",
          intervention_who: "Umeå Energi",
          intervention_what: "Extend district heating network",
          intervention_when: "2025–2026",
          intervention_how: "Investment programme",
        },
        umeaHits,
      ),
      measure(
        {
          measure_text: "Expand the cycle path network",
          intervention_who: "municipality",
          intervention_what: "build cycle paths",
          intervention_when: "none",
          intervention_how: "none",
          activity_shifts: [
            {
              activity: "demo",
              shift_from: "car",
              shift_to: "bike",
              need: "mobility",
              type: "Type Shift",
              type_reasoning: "",
              score: 4,
              reasoning: "",
              transition_element_gate_domain: "Transport",
              transition_element_matches: [],
              transition_element_candidates: [],
            },
          ],
        },
        umeaHits,
      ),
    ],
    umeaHits,
    [
      goal({
        id: "umea-nz",
        description: "Umeå ska vara klimatneutralt senast 2040",
        targetType: "CLIMATE_NEUTRAL",
        targetYear: 2040,
        reductionPercent: 100,
      }),
      goal({
        id: "umea-nz-enabling",
        description:
          "Kommunen ska skapa förutsättningar för att invånarnas konsumtion är klimatneutral 2045",
        targetType: "CLIMATE_NEUTRAL",
        targetYear: 2045,
        scope: "CONSUMPTION",
        enablingTarget: true,
      }),
      goal({
        id: "umea-2030",
        description: "Utsläppen ska minska med 63 % till 2030 jämfört med 1990",
        targetYear: 2030,
        baselineYear: 1990,
        targetDirection: "REDUCE_BY",
        targetValue: 63,
        targetUnit: "%",
        reductionPercent: 63,
      }),
      goal({
        id: "umea-transport",
        description: "Transportutsläppen ska minska med 70 % till 2030",
        sector: "Transport",
        targetYear: 2030,
        targetDirection: "REDUCE_BY",
        targetValue: 70,
        targetUnit: "%",
      }),
    ],
  ),
  muni(
    "Skellefteå",
    [
      measure(
        {
          measure_text: "Investigate battery storage at industrial sites",
          intervention_who: "kommunen",
          intervention_what: "Feasibility study for storage",
          intervention_when: "under the plan period",
          intervention_how: "none",
        },
        skellefteaHits,
      ),
      measure(
        {
          measure_text: "Reduce transport emissions",
          intervention_what: "work toward fossil-free transport",
        },
        skellefteaHits,
      ),
    ],
    skellefteaHits,
  ),
  muni(
    "Lycksele",
    [
      measure({
        measure_text: "Adopt a municipal climate budget",
        intervention_who: "Kommunstyrelsen",
        intervention_what: "Adopt annual climate budget",
        intervention_when: "2024",
        intervention_how: "Council decision",
      }),
    ],
    [],
    [],
  ),
];

export const WEBSITE_V2_DEMO_EMISSIONS: SectorYearEmissions[] = [
  {
    municipalityName: "Umeå",
    byYear: {
      "2023": {
        Transporter: 120_000,
        "El och fjärrvärme": 40_000,
        Jordbruk: 15_000,
        Industri: 25_000,
        Avfall: 8_000,
        "Egen uppvärmning": 18_000,
        Arbetsmaskiner: 22_000,
      },
    },
  },
  {
    municipalityName: "Skellefteå",
    byYear: {
      "2023": {
        Industri: 90_000,
        Transporter: 55_000,
        "El och fjärrvärme": 30_000,
        Jordbruk: 12_000,
      },
    },
  },
  {
    municipalityName: "Lycksele",
    byYear: {
      "2023": {
        Jordbruk: 22_000,
        Transporter: 18_000,
        "El och fjärrvärme": 9_000,
      },
    },
  },
];
