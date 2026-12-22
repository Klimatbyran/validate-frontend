/**
 * Activity-shift type balance for Explore Shifts & interventions.
 *
 * Six ScoreShiftType categories become hexagon vertices. Strength on each
 * spoke is relative to the dominant type in scope (count / max), so an even
 * mix reads as a regular hexagon and a single dominant type reads as a spike.
 */

import type {
  ExploreMunicipalityRecord,
  ShiftsBalanceScope,
} from "./explore-types";
import { foldRegionName, namesMatch } from "./municipality-names";

export type { ShiftsBalanceScope };

/** Same six labels Explore / pipeline emit on activity_shifts[].type. */
export const ACTIVITY_SHIFT_TYPES = [
  "Type Shift",
  "Resource Shift",
  "Utilisation Shift",
  "Work Efficiency Shift",
  "Resource Efficiency Shift",
  "Carbon Shift",
] as const;

export type ActivityShiftTypeId = (typeof ACTIVITY_SHIFT_TYPES)[number];

export interface ActivityShiftTypeAxis {
  id: ActivityShiftTypeId;
  /** Short vertex label for the SVG. */
  shortLabel: string;
  /** Full label for the side list. */
  label: string;
  /** One-line reading of what the category means. */
  hint: string;
  count: number;
  /** Share of typed shifts in scope (0–1). */
  share: number;
  /** 0–1 relative to the dominant type; null when scope has no typed shifts. */
  strength: number | null;
  display: string;
}

export interface ActivityShiftBalanceModel {
  axes: ActivityShiftTypeAxis[];
  totalShifts: number;
  measureCount: number;
  municipalityCount: number;
  hasAnyStrength: boolean;
  /** Place label for the current scope, or null for All. */
  scopeLabel: string | null;
}

const TYPE_META: Record<
  ActivityShiftTypeId,
  { shortLabel: string; hint: string }
> = {
  "Type Shift": {
    shortLabel: "Type",
    hint: "Replace the system or technology (e.g. petrol car → EV).",
  },
  "Resource Shift": {
    shortLabel: "Resource",
    hint: "Same system, lower-carbon input (e.g. diesel → biofuel).",
  },
  "Utilisation Shift": {
    shortLabel: "Utilisation",
    hint: "Less / shared use of the same activity (e.g. car-sharing).",
  },
  "Work Efficiency Shift": {
    shortLabel: "Work eff.",
    hint: "Same result with less work (e.g. building retrofit).",
  },
  "Resource Efficiency Shift": {
    shortLabel: "Resource eff.",
    hint: "Same result with less of a resource (e.g. old street lights → LED street lights).",
  },
  "Carbon Shift": {
    shortLabel: "Carbon",
    hint: "Sequester or utilise CO₂ (e.g. carbon capture and storage).",
  },
};

/** Map Prisma enum / spaced labels onto the canonical Explore label. */
export function normalizeActivityShiftType(
  raw: string | null | undefined,
): ActivityShiftTypeId | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if ((ACTIVITY_SHIFT_TYPES as readonly string[]).includes(trimmed)) {
    return trimmed as ActivityShiftTypeId;
  }
  const compact = trimmed.replace(/\s+/g, "");
  const fromEnum: Record<string, ActivityShiftTypeId> = {
    TypeShift: "Type Shift",
    ResourceShift: "Resource Shift",
    UtilisationShift: "Utilisation Shift",
    WorkEfficiencyShift: "Work Efficiency Shift",
    ResourceEfficiencyShift: "Resource Efficiency Shift",
    CarbonShift: "Carbon Shift",
  };
  return fromEnum[compact] ?? null;
}

export function filterRecordsForShiftBalance(
  records: ExploreMunicipalityRecord[],
  scope: ShiftsBalanceScope,
  placeName: string | null,
): ExploreMunicipalityRecord[] {
  if (scope === "all" || !placeName) return records;
  if (scope === "municipality") {
    return records.filter((r) => namesMatch(r.name, placeName));
  }
  const target = foldRegionName(placeName);
  return records.filter((r) => {
    const region = r.regionName ?? r.county;
    if (!region) return false;
    return foldRegionName(region) === target;
  });
}

export function listShiftBalancePlaces(
  records: ExploreMunicipalityRecord[],
  scope: Exclude<ShiftsBalanceScope, "all">,
): string[] {
  if (scope === "municipality") {
    return [...records]
      .filter((r) =>
        r.measures.some((m) => (m.activity_shifts ?? []).length > 0),
      )
      .map((r) => r.name)
      .sort((a, b) => a.localeCompare(b, "sv"));
  }
  const regions = new Set<string>();
  for (const record of records) {
    const region = record.regionName ?? record.county;
    if (!region) continue;
    if (record.measures.some((m) => (m.activity_shifts ?? []).length > 0)) {
      regions.add(region.replace(/\s+län$/i, "").trim() || region);
    }
  }
  return [...regions].sort((a, b) => a.localeCompare(b, "sv"));
}

export function buildActivityShiftBalanceModel(
  records: ExploreMunicipalityRecord[],
  scopeLabel: string | null = null,
): ActivityShiftBalanceModel {
  const counts = Object.fromEntries(
    ACTIVITY_SHIFT_TYPES.map((id) => [id, 0]),
  ) as Record<ActivityShiftTypeId, number>;
  const measuresWithShift = new Set<string>();
  const municipalities = new Set<string>();

  for (const record of records) {
    for (const measure of record.measures) {
      const shifts = measure.activity_shifts ?? [];
      if (shifts.length === 0) continue;
      let typed = false;
      for (const shift of shifts) {
        const type = normalizeActivityShiftType(shift.type);
        if (!type) continue;
        counts[type] += 1;
        typed = true;
      }
      if (typed) {
        measuresWithShift.add(`${record.id}::${measure.measure_text}`);
        municipalities.add(record.name);
      }
    }
  }

  const totalShifts = ACTIVITY_SHIFT_TYPES.reduce(
    (sum, id) => sum + counts[id],
    0,
  );
  const maxCount = Math.max(...ACTIVITY_SHIFT_TYPES.map((id) => counts[id]), 0);

  const axes: ActivityShiftTypeAxis[] = ACTIVITY_SHIFT_TYPES.map((id) => {
    const count = counts[id];
    const share = totalShifts === 0 ? 0 : count / totalShifts;
    const strength =
      totalShifts === 0 || maxCount === 0 ? null : count / maxCount;
    const meta = TYPE_META[id];
    return {
      id,
      shortLabel: meta.shortLabel,
      label: id,
      hint: meta.hint,
      count,
      share,
      strength,
      display:
        totalShifts === 0 ? "—" : `${count} · ${Math.round(share * 100)}%`,
    };
  });

  return {
    axes,
    totalShifts,
    measureCount: measuresWithShift.size,
    municipalityCount: municipalities.size,
    hasAnyStrength: axes.some((a) => a.strength != null && a.strength > 0),
    scopeLabel,
  };
}

/**
 * Regular hexagon vertices, pointy-top, in a 0–100 box.
 * Radius stays modest so labels can sit outside the shape inside a padded viewBox.
 */
export const HEXAGON_VERTICES = (() => {
  const center = { x: 50, y: 50 };
  const radius = 33;
  return ACTIVITY_SHIFT_TYPES.map((_, i) => {
    // Start at top (−90°), go clockwise.
    const angle = -Math.PI / 2 + (i * Math.PI) / 3;
    return {
      x: center.x + radius * Math.cos(angle),
      y: center.y + radius * Math.sin(angle),
    };
  });
})();

export const HEXAGON_CENTER = { x: 50, y: 50 };

export function pointOnHexSpoke(
  vertexIndex: number,
  strength: number,
  center = HEXAGON_CENTER,
): { x: number; y: number } {
  const t = Math.min(1, Math.max(0, strength));
  const vertex = HEXAGON_VERTICES[vertexIndex] ?? HEXAGON_VERTICES[0]!;
  return {
    x: center.x + (vertex.x - center.x) * t,
    y: center.y + (vertex.y - center.y) * t,
  };
}

export function hexagonPolygonPoints(strengths: Array<number | null>): string {
  return strengths
    .map((s, i) => {
      const p = pointOnHexSpoke(i, s ?? 0);
      return `${p.x.toFixed(2)},${p.y.toFixed(2)}`;
    })
    .join(" ");
}

export function hexGuideRingPoints(fraction: number): string {
  const f = Math.min(1, Math.max(0, fraction));
  return HEXAGON_VERTICES.map((_, i) => {
    const p = pointOnHexSpoke(i, f);
    return `${p.x.toFixed(2)},${p.y.toFixed(2)}`;
  }).join(" ");
}

/** Label anchors outside each vertex for SVG text (padded viewBox). */
export const HEXAGON_LABEL_ANCHORS = HEXAGON_VERTICES.map((v, i) => {
  const dx = v.x - HEXAGON_CENTER.x;
  const dy = v.y - HEXAGON_CENTER.y;
  // Pull labels further out from the smaller hex so full words fit.
  const scale = 1.48;
  const x = HEXAGON_CENTER.x + dx * scale;
  const y = HEXAGON_CENTER.y + dy * scale;
  let anchor: "start" | "middle" | "end" = "middle";
  if (i === 1 || i === 2) anchor = "start";
  if (i === 4 || i === 5) anchor = "end";
  // Nudge top/bottom labels so multi-line text clears the shape.
  const yNudge = i === 0 ? -2 : i === 3 ? 3 : 0;
  return { x, y: y + yNudge, anchor };
});
