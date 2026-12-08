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
import { computeActionConcreteness } from "./action-concreteness-score";
import {
  pickWebsiteV2ClimateTargets,
  type WebsiteV2ClimateTargets,
} from "./website-v2-climate-targets";
import {
  computeEmissionFocusGap,
  type EmissionFocusGapResult,
  type FocusMatchVerdict,
  type SectorFocusRow,
} from "./website-kpis";
import type { SectorYearEmissions } from "./explore-types";

export interface WebsiteV2PlaceBundle {
  record: ExploreMunicipalityRecord;
  concreteness: ReturnType<typeof computeActionConcreteness>;
  gap: EmissionFocusGapResult;
  /** Pipeline-deduped climate measures (ExtractedMeasure rows). */
  uniqueMeasureCount: number;
  exactTefHits: TefHit[];
  exactTefCount: number;
  /** Null when targets have not been classified for this plan yet. */
  climateTargets: WebsiteV2ClimateTargets | null;
}

export interface EmissionsVsActionsRow extends SectorFocusRow {
  /** Sector's share of all sector-tagged actions (a multi-sector action counts in each). */
  actionShare: number;
  isLargestSource: boolean;
}

/** Rows for the diverging emissions-vs-actions chart, largest emitter first; empty without emissions data. */
export function emissionsVsActionsRows(
  rows: SectorFocusRow[],
): EmissionsVsActionsRow[] {
  if (!rows.some((r) => r.emissionShare > 0)) return [];
  const totalTags = rows.reduce((sum, r) => sum + r.measureCount, 0);
  const largestShare = Math.max(...rows.map((r) => r.emissionShare));
  return rows
    .filter((r) => r.emissionShare > 0 || r.measureCount > 0)
    .sort((a, b) => b.emissionShare - a.emissionShare)
    .map((r) => ({
      ...r,
      actionShare: totalTags === 0 ? 0 : r.measureCount / totalTags,
      isLargestSource: r.emissionShare === largestShare,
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
  /**
   * Activity shifts on the measure, labeled as "from → to" when both sides
   * exist. These are the shifts themselves — not a separate "flow" concept.
   */
  activityShifts: string[];
  /** Distinct shift_from values (grouping axis when browsing by shift). */
  shiftFromLabels: string[];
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
    const activityShifts = new Set<string>();
    const shiftFromLabels = new Set<string>();

    // Same evidence as biggest-source fit: gate domains + catalogue matches
    // on the measure's own activity_shifts (explicit and implied).
    for (const shift of measure.activity_shifts ?? []) {
      const from = shift.shift_from?.trim();
      const to = shift.shift_to?.trim();
      if (from) shiftFromLabels.add(from);
      if (from && to) activityShifts.add(`${from} → ${to}`);
      else if (from) activityShifts.add(from);
      const gated = tefSectorFromGateDomain(
        shift.transition_element_gate_domain,
      );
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
      activityShifts: [...activityShifts],
      shiftFromLabels: [...shiftFromLabels],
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

/**
 * Group measures by primary activity-shift `shift_from` only.
 * Do not group by destination (`shift_to`) or invent a separate flow label.
 */
export function groupMeasuresByActivityShiftFrom(
  rows: MeasureBrowseRow[],
): Array<{
  shiftFromId: string;
  label: string;
  rows: MeasureBrowseRow[];
}> {
  const buckets = new Map<string, MeasureBrowseRow[]>();
  for (const row of rows) {
    const key = row.shiftFromLabels[0] ?? "No activity shift extracted";
    const list = buckets.get(key) ?? [];
    list.push(row);
    buckets.set(key, list);
  }
  return [...buckets.entries()]
    .sort(([a], [b]) => a.localeCompare(b, "sv"))
    .map(([label, grouped]) => ({
      shiftFromId: label,
      label,
      rows: grouped,
    }));
}

export function buildWebsiteV2PlaceBundle(
  record: ExploreMunicipalityRecord,
  sectorEmissions: SectorYearEmissions[],
): WebsiteV2PlaceBundle {
  const exact = exactTefHits(record);
  const uniqueThemeIds = new Set(exact.map((h) => h.stableId));
  return {
    record,
    concreteness: computeActionConcreteness(record),
    gap: computeEmissionFocusGap(record, sectorEmissions),
    uniqueMeasureCount: uniqueMeasureCount(record),
    exactTefHits: exact,
    /** Distinct catalogue theme IDs with at least one explicit match. */
    exactTefCount: uniqueThemeIds.size,
    climateTargets: pickWebsiteV2ClimateTargets(record),
  };
}

/** Encode focus match for choropleth: match=1, partial=0.5, miss=0, else null. */
export function focusMatchMapValue(verdict: FocusMatchVerdict): number | null {
  switch (verdict) {
    case "match":
      return 1;
    case "partial":
      return 0.5;
    case "miss":
      return 0;
    case "not-assessable":
      return null;
  }
}

export function focusMatchChipLabel(verdict: FocusMatchVerdict): string {
  switch (verdict) {
    case "match":
      return "Yes";
    case "partial":
      return "Partly";
    case "miss":
      return "Not really";
    case "not-assessable":
      return "Not enough data";
  }
}
