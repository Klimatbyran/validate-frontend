/**
 * Website visuals v2 KPI helpers: unique measures + exact (non-implied) TEF lists.
 */

import type { ExploreMunicipalityRecord, TefHit } from "./explore-types";
import type { Measure } from "./measures-types";
import {
  parseTefIndex,
  sectorIdFromGroup,
  sectorIdFromIndex,
  TEF_SECTORS,
  type TefSectorId,
} from "./tef-framework";
import { tefSectorFromGateDomain } from "./tef-sector-signals";
import {
  computeActionConcreteness,
  transitionOf,
} from "./action-concreteness-score";
import {
  pickWebsiteV2ClimateTargets,
  type WebsiteV2ClimateTargets,
} from "./website-v2-climate-targets";
import {
  computeEmissionFocusGap,
  type EmissionFocusGapResult,
  type SectorFocusRow,
} from "./website-kpis";
import type { ActivityShift } from "./measures-types";
import type { SectorYearEmissions } from "./explore-types";
import {
  ACTIVITY_SHIFT_TYPES,
  normalizeActivityShiftType,
  type ActivityShiftTypeId,
} from "./explore-shift-balance";

export interface WebsiteV2PlaceBundle {
  record: ExploreMunicipalityRecord;
  concreteness: ReturnType<typeof computeActionConcreteness>;
  gap: EmissionFocusGapResult;
  /** Emissions covered by specific actions (mirrors Unearth API `emissionsCoverage`). */
  coverage: EmissionsCoverageResult;
  /** Pipeline-deduped climate measures (ExtractedMeasure rows). */
  uniqueMeasureCount: number;
  exactTefHits: TefHit[];
  exactTefCount: number;
  /** Null when targets have not been classified for this plan yet. */
  climateTargets: WebsiteV2ClimateTargets | null;
}

/** A sector is covered when it has at least this many specific shifts. */
export const COVERED_SECTOR_MIN_SPECIFIC_SHIFTS = 2;

export interface EmissionsCoverageRow extends SectorFocusRow {
  /** Distinct specific from → to shifts tagged to the sector. */
  specificShiftCount: number;
  covered: boolean;
}

export interface EmissionsCoverageResult {
  /** Share (0–1) of mapped six-sector emissions in covered sectors; null when not assessable. */
  coverage: number | null;
  /**
   * Share (0–1) of local emissions (without international transport) in work
   * machinery and product use, which no sector counts; null without emissions.
   */
  uncountedShare: number | null;
  rows: EmissionsCoverageRow[];
}

/** TEF sectors a shift is tagged to: gate domain plus catalogue matches (explicit and implied). */
function sectorsForShift(shift: ActivityShift): Set<TefSectorId> {
  const sectors = new Set<TefSectorId>();
  const gated = tefSectorFromGateDomain(shift.transition_element_gate_domain);
  if (gated) sectors.add(gated);
  for (const match of shift.transition_element_matches ?? []) {
    const fromIndex = sectorIdFromIndex(parseTefIndex(match.short_label));
    if (fromIndex !== "other") {
      sectors.add(fromIndex);
      continue;
    }
    const fromGroup = sectorIdFromGroup(
      match.sector_path.split(">")[0]?.trim() ?? "",
    );
    if (fromGroup !== "other") sectors.add(fromGroup);
  }
  return sectors;
}

/**
 * Mirrors climate-plans-pipeline `sectorSpecificShiftCounts` + Unearth API
 * `computeFocusFromCounts`: a sector is covered with ≥2 distinct from → to
 * shifts where at least one measure names a concrete what; coverage is the emission share of
 * covered sectors. A shift counts in every sector any of its occurrences is
 * tagged to. Null without emissions or before any action is sector-tagged.
 */
export function computeEmissionsCoverage(
  record: ExploreMunicipalityRecord,
  gap: EmissionFocusGapResult,
  concreteness: ReturnType<typeof computeActionConcreteness>,
): EmissionsCoverageResult {
  const sectorsByTransition = new Map<string, Set<TefSectorId>>();
  for (const measure of record.measures) {
    for (const shift of measure.activity_shifts ?? []) {
      const transition = transitionOf(shift);
      if (!transition) continue;
      const sectors = sectorsByTransition.get(transition.key) ?? new Set();
      for (const sector of sectorsForShift(shift)) sectors.add(sector);
      sectorsByTransition.set(transition.key, sectors);
    }
  }
  const counts = new Map<TefSectorId, number>();
  for (const transition of concreteness.transitions) {
    // Best = highest score, and a measure without a what scores 0.
    if (transition.best.what !== 1) continue;
    for (const sector of sectorsByTransition.get(transition.key) ?? []) {
      counts.set(sector, (counts.get(sector) ?? 0) + 1);
    }
  }
  const rows: EmissionsCoverageRow[] = gap.rows.map((row) => {
    const specificShiftCount = counts.get(row.sectorId) ?? 0;
    return {
      ...row,
      specificShiftCount,
      covered: specificShiftCount >= COVERED_SECTOR_MIN_SPECIFIC_SHIFTS,
    };
  });
  const tagged = rows.some((row) => row.measureCount > 0);
  const coverage =
    gap.totalMappedTonnes > 0 && tagged
      ? rows.reduce(
          (sum, row) => sum + (row.covered ? row.emissionShare : 0),
          0,
        )
      : null;
  const uncountedShare =
    gap.totalMappedTonnes > 0
      ? gap.uncountedTonnes / (gap.totalMappedTonnes + gap.uncountedTonnes)
      : null;
  return { coverage, uncountedShare, rows };
}

/** Colour for a coverage share (0–1), matching the website's thresholds. */
export function coverageValueClass(coverage: number | null): string {
  if (coverage == null) return "text-gray-02";
  if (coverage >= 0.7) return "text-blue-03";
  if (coverage >= 0.35) return "text-orange-02";
  return "text-pink-03";
}

export interface EmissionsVsActionsRow extends EmissionsCoverageRow {
  /** Sector's share of all sector-tagged actions (a multi-sector action counts in each). */
  actionShare: number;
}

/** Rows for the diverging emissions-vs-actions chart, largest emitter first; empty without emissions data. */
export function emissionsVsActionsRows(
  rows: EmissionsCoverageRow[],
): EmissionsVsActionsRow[] {
  if (!rows.some((r) => r.emissionShare > 0)) return [];
  const totalTags = rows.reduce((sum, r) => sum + r.measureCount, 0);
  return rows
    .filter((r) => r.emissionShare > 0 || r.measureCount > 0)
    .sort((a, b) => b.emissionShare - a.emissionShare)
    .map((r) => ({
      ...r,
      actionShare: totalTags === 0 ? 0 : r.measureCount / totalTags,
    }));
}

/** Unique climate-related measures = pipeline measure rows (already similar-group deduped). */
export function uniqueMeasureCount(record: ExploreMunicipalityRecord): number {
  return record.measures.length;
}

/**
 * Exact TEF matches for the expandable panel: explicit === true only.
 * Includes official + proposed catalogue sources; drops implied and
 * runtime-shadow gap attachments.
 */
export function exactTefHits(record: ExploreMunicipalityRecord): TefHit[] {
  const seen = new Set<string>();
  const out: TefHit[] = [];
  for (const hit of record.tefHits) {
    if (hit.explicit !== true) continue;
    if ((hit.source ?? "official") === "runtime-shadow") continue;
    const key = `${hit.stableId}::${(hit.measureText ?? "").trim()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(hit);
  }
  return out;
}

export function sectorIdForHit(hit: TefHit): TefSectorId | "other" {
  const index = parseTefIndex(hit.shortLabel);
  if (index) {
    const fromIndex = sectorIdFromIndex(index);
    if (fromIndex !== "other") return fromIndex;
  }
  return sectorIdFromGroup(hit.group);
}

export function sectorLabel(id: TefSectorId | "other"): string {
  if (id === "other") return "Other / cross-cutting";
  return TEF_SECTORS.find((s) => s.id === id)?.label ?? id;
}

export interface MeasureBrowseRow {
  measure: Measure;
  sectors: Array<TefSectorId | "other">;
  exactTefLabels: string[];
  impliedTefCount: number;
  /** Distinct activity-shift categories on the measure, in Type Balance order. */
  shiftCategories: ActivityShiftTypeId[];
}

export function browseMeasures(
  record: ExploreMunicipalityRecord,
): MeasureBrowseRow[] {
  return record.measures.map((measure) => {
    const text = measure.measure_text?.trim() ?? "";
    const hits = record.tefHits.filter(
      (h) => (h.measureText ?? "").trim() === text,
    );
    const sectors = new Set<TefSectorId | "other">();
    const exactTefLabels: string[] = [];
    let impliedTefCount = 0;
    const categories = new Set<ActivityShiftTypeId>();

    // Same evidence as the sector chart: gate domains + catalogue matches
    // on the measure's own activity_shifts (explicit and implied).
    for (const shift of measure.activity_shifts ?? []) {
      const category = normalizeActivityShiftType(shift.type);
      if (category) categories.add(category);
      for (const sector of sectorsForShift(shift)) sectors.add(sector);
    }

    for (const hit of hits) {
      if ((hit.source ?? "official") === "runtime-shadow") continue;
      sectors.add(sectorIdForHit(hit));
      if (hit.explicit === true) {
        exactTefLabels.push(hit.shortLabel);
      } else if (hit.explicit === false) {
        impliedTefCount += 1;
      }
    }
    return {
      measure,
      sectors: [...sectors],
      exactTefLabels,
      impliedTefCount,
      shiftCategories: ACTIVITY_SHIFT_TYPES.filter((id) => categories.has(id)),
    };
  });
}

export function groupExactTefsBySector(
  hits: TefHit[],
): Array<{ sectorId: TefSectorId | "other"; label: string; hits: TefHit[] }> {
  const buckets = new Map<TefSectorId | "other", TefHit[]>();
  for (const hit of hits) {
    const id = sectorIdForHit(hit);
    const list = buckets.get(id) ?? [];
    list.push(hit);
    buckets.set(id, list);
  }
  const order: Array<TefSectorId | "other"> = [
    ...TEF_SECTORS.map((s) => s.id),
    "other",
  ];
  return order
    .filter((id) => (buckets.get(id)?.length ?? 0) > 0)
    .map((id) => ({
      sectorId: id,
      label: sectorLabel(id),
      hits: (buckets.get(id) ?? [])
        .slice()
        .sort((a, b) => a.shortLabel.localeCompare(b.shortLabel, "sv")),
    }));
}

export function groupMeasuresBySector(rows: MeasureBrowseRow[]): Array<{
  sectorId: TefSectorId | "other";
  label: string;
  rows: MeasureBrowseRow[];
}> {
  const buckets = new Map<TefSectorId | "other", MeasureBrowseRow[]>();
  for (const row of rows) {
    const ids = row.sectors.length > 0 ? row.sectors : (["other"] as const);
    // Place each measure once — prefer first TEF sector, else Other.
    const id = ids[0]!;
    const list = buckets.get(id) ?? [];
    list.push(row);
    buckets.set(id, list);
  }
  const order: Array<TefSectorId | "other"> = [
    ...TEF_SECTORS.map((s) => s.id),
    "other",
  ];
  return order
    .filter((id) => (buckets.get(id)?.length ?? 0) > 0)
    .map((id) => ({
      sectorId: id,
      label: sectorLabel(id),
      rows: buckets.get(id) ?? [],
    }));
}

export const NO_SHIFT_CATEGORY = "No shift category";

/** Group measures by shift category; a measure with several appears in each. */
export function groupMeasuresByShiftCategory(rows: MeasureBrowseRow[]): Array<{
  categoryId: ActivityShiftTypeId | typeof NO_SHIFT_CATEGORY;
  label: string;
  rows: MeasureBrowseRow[];
}> {
  const groups: Array<{
    categoryId: ActivityShiftTypeId | typeof NO_SHIFT_CATEGORY;
    label: string;
    rows: MeasureBrowseRow[];
  }> = ACTIVITY_SHIFT_TYPES.map((id) => ({
    categoryId: id,
    label: id,
    rows: rows.filter((row) => row.shiftCategories.includes(id)),
  }));
  groups.push({
    categoryId: NO_SHIFT_CATEGORY,
    label: NO_SHIFT_CATEGORY,
    rows: rows.filter((row) => row.shiftCategories.length === 0),
  });
  return groups.filter((group) => group.rows.length > 0);
}

export function buildWebsiteV2PlaceBundle(
  record: ExploreMunicipalityRecord,
  sectorEmissions: SectorYearEmissions[],
): WebsiteV2PlaceBundle {
  const exact = exactTefHits(record);
  const uniqueThemeIds = new Set(exact.map((h) => h.stableId));
  const concreteness = computeActionConcreteness(record);
  const gap = computeEmissionFocusGap(record, sectorEmissions);
  return {
    record,
    concreteness,
    gap,
    coverage: computeEmissionsCoverage(record, gap, concreteness),
    uniqueMeasureCount: uniqueMeasureCount(record),
    exactTefHits: exact,
    /** Distinct catalogue theme IDs with at least one explicit match. */
    exactTefCount: uniqueThemeIds.size,
    climateTargets: pickWebsiteV2ClimateTargets(record),
  };
}
