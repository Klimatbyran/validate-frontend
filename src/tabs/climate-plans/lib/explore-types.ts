import type {
  MatchConfidence,
  Measure,
  MunicipalityMeasures,
} from "./measures-types";
import type { TefHitSource } from "./tef-hit-source";

export type ExploreDataSource =
  | "pipeline-measures"
  | "pipeline-commitments"
  | "pipeline-markdown"
  | "municipality-sources"
  | "unearth-sector-emissions";

export interface TefHit {
  stableId: string;
  shortLabel: string;
  sectorPath: string;
  group: string;
  confidence: MatchConfidence;
  measureText: string;
  /** Taxonomy match description when present. */
  description: string;
  /**
   * Whether the measure's own text directly names this TEF (explicit) vs only a
   * reasonable inference (implied). Undefined on matches made before this field
   * existed (older pipeline runs).
   */
  explicit?: boolean;
  /**
   * official = active catalogue; proposed = STE catalogue shadows; runtime-shadow
   * = DB ShadowTransitionElement attached after weak-match review.
   */
  source: TefHitSource;
  /**
   * Pipeline gate domain for the activity shift (activity_shifts
   * .transition_element_gate_domain, e.g. "Waste"). Used to place extended and
   * shadow TEFs whose catalogue entry has no sector yet.
   */
  gateDomain?: string | null;
  shiftFrom: string;
  shiftTo: string;
  need: string;
  shiftScore: number;
  interventionWho: string;
  interventionWhat: string;
  interventionHow: string;
  interventionScore: number;
}

/**
 * Pipeline climate-target commitment shaped for Explore Goal tracking.
 * Mapped from GET /explore/plans climateTargets[] (Commitment.climateTarget).
 */
export interface QuantifiedGoal {
  id: string;
  description: string;
  /** Derived REDUCE_BY % or 100 for net-zero-like types; null when not scor able as %. */
  reductionPercent: number | null;
  baselineYear: number | null;
  targetYear: number | null;
  /** EmissionsBoundary enum string, or NOT_STATED. */
  scope: string;
  sector: string;
  targetType: string;
  targetDirection: "REDUCE_BY" | "REACH_LEVEL" | null;
  targetValue: number | null;
  targetUnit: string | null;
  intensityMetric: string | null;
  enablingTarget: boolean;
  historic: boolean;
  horizon: "NEAR_TERM" | "LONG_TERM" | null;
  sourceQuote: string;
}

export interface ExploreMunicipalityRecord {
  id: string;
  name: string;
  regionName: string | null;
  measures: Measure[];
  commitmentCount: number;
  commitmentSource: "pipeline-commitments" | "measures-as-proxy";
  climateRelevantCommitmentCount: number | null;
  /** Unique similar-groups after climate + actionable filters. Null without pipeline commitments. */
  climateCommitmentGroupCount: number | null;
  /** Commitments with adaptation === true. Null without pipeline commitments. */
  adaptationCommitmentCount: number | null;
  /** Commitments with empty originatesFrom (municipality's own). Null without pipeline. */
  ownCommitmentCount: number | null;
  /** Deduped companion DocumentReference groups. Null when plan extras not loaded. */
  companionReferenceCount: number | null;
  /**
   * Commitments with climateTarget === true. Null when the plan has not been
   * climate-target classified yet (older runs / missing API fields).
   */
  climateTargetCount: number | null;
  /** Subset of climate targets Explore can score as a % reduction path. */
  quantifiedClimateTargetCount: number | null;
  markdownChars: number | null;
  tefHits: TefHit[];
  /** Live climate targets from the pipeline (empty when none / unclassified). */
  goals: QuantifiedGoal[];
  documentTitle: string | null;
  adoptedYear: number | null;
  sourceUrl: string | null;
  county: string | null;
  dataSources: ExploreDataSource[];
}

export interface SectorYearEmissions {
  municipalityName: string;
  /** year -> sector label -> tonnes CO2e */
  byYear: Record<string, Record<string, number>>;
}

export interface ExploreDataset {
  municipalities: ExploreMunicipalityRecord[];
  measuresOnly: MunicipalityMeasures[];
  sectorEmissions: SectorYearEmissions[];
  sectorEmissionsError: string | null;
}

export interface TefGroupStrength {
  group: string;
  /** Unique measures in this group (same as uniqueMeasureCount). */
  hitCount: number;
  uniqueTefCount: number;
  uniqueMeasureCount: number;
  weightedStrength: number;
  /** Share of unique measures whose best match confidence is high. */
  highShare: number;
}

export interface PipelineCommitment {
  text: string;
  climateRelevant: boolean | null;
  actionable: boolean | null;
  similarGroupId: string | null;
  adaptation: boolean | null;
  originatesFrom: string[];
}

export type MapKpiId =
  | "uniqueCommitments"
  | "climateRelevantCommitments"
  | "climateCommitmentGroups"
  | "climateTargetCount"
  | "quantifiedClimateTargetCount"
  | "distinctTefs"
  | "distinctTefGroups"
  | "tefGroupStrength"
  | "avgInterventionScore"
  | "avgActivityShiftScore"
  | "planChars"
  | "climateRelevantShare"
  | "measureCount"
  | "interventionActiveShare"
  | "interventionSpecificityShare"
  | "interventionCompletenessShare"
  | "highInterventionShare"
  | "highActivityShiftShare"
  | "adaptationShare"
  | "ownCommitmentShare"
  | "explicitTefShare"
  | "broadWordingShare"
  | "tefMatchRate"
  | "shadowHitCount"
  | "companionReferenceCount"
  | "emissionFocusGap";

export type ExploreViewId =
  | "map"
  | "goals"
  | "shifts"
  | "tef-framework"
  | "anatomy"
  | "website"
  | "website-v2";
export type ClimatePlansTabId = "explore" | "measures" | "taxonomy";
export type MapGeoLevel = "municipality" | "region";
export type TefFrameworkScope = "all" | "municipality" | "region";
export type TefFrameworkMetric = "hits" | "strength" | "municipalities";
/** 3d = emission-scaled sector pillars (default); grid = catalogue heatmap. */
export type TefFrameworkLayout = "3d" | "grid";
/** How 3d pillar height is scaled. */
export type TefFrameworkHeightMode = "share" | "tonnes";
export type GoalsLayoutId = "list" | "atlas";
/** Atlas clustering axis for goal grouping. */
export type GoalsGroupById =
  | "reduction"
  | "status"
  | "deadline"
  | "boundary"
  | "type";
export type ShiftsLayoutId = "compare" | "shifts" | "types" | "balance";
/** Scope for activity-shift type hexagon (mirrors TEF framework scope). */
export type ShiftsBalanceScope = "all" | "municipality" | "region";
