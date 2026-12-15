import type { Measure } from "./measures-types";
import type {
  ExploreMunicipalityRecord,
  MapKpiId,
  PipelineCommitment,
  SectorYearEmissions,
  TefGroupStrength,
  TefHit,
} from "./explore-types";
import { inferMatchConfidence, tefGroupFromSectorPath } from "./tef-groups";
import { foldPlaceName } from "./municipality-names";
import {
  classifyCatalogueTefHit,
  runtimeShadowStableId,
} from "./tef-hit-source";
import { computeEmissionFocusGap } from "./website-kpis";
import {
  broadWordingShare,
  interventionCompletenessShare,
} from "./plan-concreteness";
import {
  bestConfidence,
  groupTefHitsByMeasure,
  measureWeightedStrength,
  uniqueTefMeasureCount,
} from "./tef-measure-groups";

export function collectTefHits(measures: Measure[]): TefHit[] {
  const hits: TefHit[] = [];
  for (const measure of measures) {
    for (const shift of measure.activity_shifts ?? []) {
      for (const match of shift.transition_element_matches ?? []) {
        const score =
          "score" in match && typeof match.score === "number"
            ? match.score
            : undefined;
        hits.push({
          stableId: match.stable_id,
          shortLabel: match.short_label,
          sectorPath: match.sector_path,
          group: tefGroupFromSectorPath(match.sector_path),
          confidence: inferMatchConfidence(match.match_confidence, score),
          measureText: measure.measure_text,
          description: match.description ?? "",
          source: classifyCatalogueTefHit({
            stableId: match.stable_id,
            shortLabel: match.short_label,
            sectorPath: match.sector_path,
          }),
          ...(typeof match.explicit === "boolean"
            ? { explicit: match.explicit }
            : {}),
          gateDomain: shift.transition_element_gate_domain ?? null,
          shiftFrom: shift.shift_from,
          shiftTo: shift.shift_to,
          need: shift.need,
          shiftScore: shift.score,
          interventionWho: measure.intervention_who,
          interventionWhat: measure.intervention_what,
          interventionHow: measure.intervention_how,
          interventionScore: measure.intervention_score,
        });
      }

      // Runtime shadow taxonomy gaps (second-pass review) — not in catalogue matches.
      if (!shift.shadow_element_id) continue;
      const status = shift.shadow_element_status;
      if (status === "rejected" || status === "merged") continue;
      const sectorPath =
        shift.shadow_element_sector_path?.trim() ||
        "Shadow Proposals > Unclassified";
      const shortLabel =
        shift.shadow_element_short_label?.trim() ||
        `Shadow gap (${shift.shadow_element_id.slice(0, 8)})`;
      hits.push({
        stableId: runtimeShadowStableId(shift.shadow_element_id),
        shortLabel,
        sectorPath,
        group: tefGroupFromSectorPath(sectorPath),
        confidence: "mid",
        measureText: measure.measure_text,
        description: shift.shadow_element_description ?? "",
        source: "runtime-shadow",
        gateDomain: shift.transition_element_gate_domain ?? null,
        shiftFrom: shift.shift_from,
        shiftTo: shift.shift_to,
        need: shift.need,
        shiftScore: shift.score,
        interventionWho: measure.intervention_who,
        interventionWhat: measure.intervention_what,
        interventionHow: measure.intervention_how,
        interventionScore: measure.intervention_score,
      });
    }
  }
  return hits;
}

/** Share of measures with both intervention who and what filled (not "none"). */
export function interventionSpecificityShare(
  measures: Measure[],
): number | null {
  if (measures.length === 0) return null;
  const filled = measures.filter(
    (m) => m.intervention_who !== "none" && m.intervention_what !== "none",
  ).length;
  return filled / measures.length;
}

/** Share of measures with a scored intervention type (not "none"). */
export function interventionActiveShare(measures: Measure[]): number | null {
  if (measures.length === 0) return null;
  const active = measures.filter(
    (m) => m.intervention_type !== "none" && m.intervention_type !== "",
  ).length;
  return active / measures.length;
}

/** Share of measures whose score is at least `threshold` (default 5 = "high"). */
export function highScoreShare(
  measures: Measure[],
  key: "activity_shift_score" | "intervention_score",
  threshold = 5,
): number | null {
  if (measures.length === 0) return null;
  return (
    measures.filter((m) => (m[key] ?? 0) >= threshold).length / measures.length
  );
}

/**
 * Share of unique measures judged explicit (ignores measures without the field).
 * A measure counts as explicit if any of its TEF match rows is explicit.
 */
export function explicitTefShare(hits: TefHit[]): number | null {
  const groups = groupTefHitsByMeasure(hits);
  const judged = groups.filter((g) => typeof g.explicit === "boolean");
  if (judged.length === 0) return null;
  return judged.filter((g) => g.explicit === true).length / judged.length;
}

/** Share of measures that produced at least one TEF match. */
export function tefMatchRate(measures: Measure[]): number | null {
  if (measures.length === 0) return null;
  const matched = measures.filter((m) =>
    (m.activity_shifts ?? []).some(
      (s) => (s.transition_element_matches ?? []).length > 0,
    ),
  ).length;
  return matched / measures.length;
}

/**
 * Count of measures with at least one active shadow TEF attachment.
 * Rejected/merged shadows keep their id on the API but are excluded here.
 */
export function shadowHitCount(measures: Measure[]): number {
  let count = 0;
  for (const measure of measures) {
    const hasActiveShadow = (measure.activity_shifts ?? []).some((shift) => {
      if (!shift.shadow_element_id) return false;
      const status = shift.shadow_element_status;
      return status !== "rejected" && status !== "merged";
    });
    if (hasActiveShadow) count += 1;
  }
  return count;
}

/** Distinct commitment texts with adaptation === true (matches commitmentCount). */
export function countAdaptationCommitments(
  commitments: PipelineCommitment[],
): number {
  return new Set(
    commitments.filter((c) => c.adaptation === true).map((c) => c.text),
  ).size;
}

/**
 * Distinct commitment texts whose target/measure is not attributed to
 * region/national/EU/other (empty originatesFrom). Matches commitmentCount.
 */
export function countOwnCommitments(commitments: PipelineCommitment[]): number {
  return new Set(
    commitments.filter((c) => c.originatesFrom.length === 0).map((c) => c.text),
  ).size;
}

export interface TopTefSummary {
  stableId: string;
  shortLabel: string;
  /** Unique measures matched to this TEF (not activity-shift rows). */
  hitCount: number;
}

/** Top TEFs by unique measure count (stable_id), for map detail → framework. */
export function topTefsByHitCount(hits: TefHit[], limit = 3): TopTefSummary[] {
  const byId = new Map<string, TefHit[]>();
  for (const hit of hits) {
    const list = byId.get(hit.stableId) ?? [];
    list.push(hit);
    byId.set(hit.stableId, list);
  }
  return [...byId.entries()]
    .map(([stableId, groupHits]) => ({
      stableId,
      shortLabel: groupHits[0]!.shortLabel,
      hitCount: uniqueTefMeasureCount(groupHits),
    }))
    .sort(
      (a, b) =>
        b.hitCount - a.hitCount || a.shortLabel.localeCompare(b.shortLabel),
    )
    .slice(0, limit);
}

export function tefGroupStrengths(hits: TefHit[]): TefGroupStrength[] {
  const byGroup = new Map<string, TefHit[]>();
  for (const hit of hits) {
    const list = byGroup.get(hit.group) ?? [];
    list.push(hit);
    byGroup.set(hit.group, list);
  }

  return [...byGroup.entries()]
    .map(([group, groupHits]) => {
      const measureGroups = groupTefHitsByMeasure(groupHits);
      const measureCount = measureGroups.length;
      const highCount = measureGroups.filter(
        (g) => bestConfidence(g.hits) === "high",
      ).length;
      return {
        group,
        hitCount: measureCount,
        uniqueTefCount: new Set(groupHits.map((h) => h.stableId)).size,
        uniqueMeasureCount: measureCount,
        weightedStrength: measureWeightedStrength(groupHits),
        highShare: measureCount === 0 ? 0 : highCount / measureCount,
      };
    })
    .sort((a, b) => b.hitCount - a.hitCount);
}

export function averageScore(
  measures: Measure[],
  key: "activity_shift_score" | "intervention_score",
): number | null {
  if (measures.length === 0) return null;
  const sum = measures.reduce((s, m) => s + (m[key] ?? 0), 0);
  return sum / measures.length;
}

export function parseYear(
  value: string | number | null | undefined,
): number | null {
  if (value == null || value === "") return null;
  const n =
    typeof value === "number" ? value : Number.parseInt(String(value), 10);
  return Number.isFinite(n) ? n : null;
}

export function parsePercent(
  value: string | number | null | undefined,
): number | null {
  if (value == null || value === "") return null;
  const n =
    typeof value === "number" ? value : Number.parseFloat(String(value));
  return Number.isFinite(n) ? n : null;
}

export function countClimateRelevantCommitments(
  commitments: PipelineCommitment[],
): number {
  return commitments.filter((c) => c.climateRelevant === true).length;
}

/**
 * Same population as pipeline `groupCommitmentsSimilar`: climate-relevant
 * and actionable commitments, collapsed by `similarGroupId`. Ungrouped
 * rows each count as their own group.
 */
export function countClimateCommitmentGroups(
  commitments: PipelineCommitment[],
): number {
  const filtered = commitments.filter(
    (c) => c.climateRelevant === true && c.actionable === true,
  );
  const groupIds = new Set<string>();
  let singletons = 0;
  for (const commitment of filtered) {
    if (commitment.similarGroupId) groupIds.add(commitment.similarGroupId);
    else singletons += 1;
  }
  return groupIds.size + singletons;
}

export interface MapKpiValue {
  numeric: number | null;
  booleanValue: boolean | null;
  kind: "numeric" | "boolean";
  unit: string;
}

export function mapKpiValue(
  record: ExploreMunicipalityRecord,
  kpi: MapKpiId,
  tefGroupFilter: string | null,
  sectorEmissions: SectorYearEmissions[] = [],
): MapKpiValue {
  const hits =
    tefGroupFilter && tefGroupFilter !== "all"
      ? record.tefHits.filter(
          (h) => foldPlaceName(h.group) === foldPlaceName(tefGroupFilter),
        )
      : record.tefHits;
  const strengths = tefGroupStrengths(hits);

  switch (kpi) {
    case "uniqueCommitments":
      return {
        numeric: record.commitmentCount,
        booleanValue: null,
        kind: "numeric",
        unit: "commitments",
      };
    case "climateRelevantCommitments":
      return {
        numeric: record.climateRelevantCommitmentCount,
        booleanValue: null,
        kind: "numeric",
        unit: "commitments",
      };
    case "climateCommitmentGroups":
      return {
        numeric: record.climateCommitmentGroupCount,
        booleanValue: null,
        kind: "numeric",
        unit: "groups",
      };
    case "climateTargetCount":
      return {
        numeric: record.climateTargetCount,
        booleanValue: null,
        kind: "numeric",
        unit: "targets",
      };
    case "quantifiedClimateTargetCount":
      return {
        numeric: record.quantifiedClimateTargetCount,
        booleanValue: null,
        kind: "numeric",
        unit: "targets",
      };
    case "distinctTefs":
      return {
        numeric: new Set(hits.map((h) => h.stableId)).size,
        booleanValue: null,
        kind: "numeric",
        unit: "TEFs",
      };
    case "distinctTefGroups":
      return {
        numeric: new Set(hits.map((h) => h.group)).size,
        booleanValue: null,
        kind: "numeric",
        unit: "groups",
      };
    case "tefGroupStrength": {
      const strength =
        tefGroupFilter && tefGroupFilter !== "all"
          ? (strengths[0]?.weightedStrength ?? 0)
          : strengths.length === 0
            ? 0
            : strengths.reduce(
                (s, g) => s + g.weightedStrength * g.hitCount,
                0,
              ) / strengths.reduce((s, g) => s + g.hitCount, 0);
      return {
        numeric: strength,
        booleanValue: null,
        kind: "numeric",
        unit: "0–1",
      };
    }
    case "avgInterventionScore":
      return {
        numeric: averageScore(record.measures, "intervention_score"),
        booleanValue: null,
        kind: "numeric",
        unit: "1–7",
      };
    case "avgActivityShiftScore":
      return {
        numeric: averageScore(record.measures, "activity_shift_score"),
        booleanValue: null,
        kind: "numeric",
        unit: "1–7",
      };
    case "planChars":
      return {
        numeric: record.markdownChars,
        booleanValue: null,
        kind: "numeric",
        unit: "chars",
      };
    case "climateRelevantShare": {
      if (
        record.climateRelevantCommitmentCount == null ||
        record.commitmentCount === 0
      ) {
        return {
          numeric: null,
          booleanValue: null,
          kind: "numeric",
          unit: "share",
        };
      }
      return {
        numeric: record.climateRelevantCommitmentCount / record.commitmentCount,
        booleanValue: null,
        kind: "numeric",
        unit: "share",
      };
    }
    case "measureCount":
      return {
        numeric: record.measures.length,
        booleanValue: null,
        kind: "numeric",
        unit: "measures",
      };
    case "interventionActiveShare":
      return {
        numeric: interventionActiveShare(record.measures),
        booleanValue: null,
        kind: "numeric",
        unit: "share",
      };
    case "interventionSpecificityShare":
      return {
        numeric: interventionSpecificityShare(record.measures),
        booleanValue: null,
        kind: "numeric",
        unit: "share",
      };
    case "interventionCompletenessShare":
      return {
        numeric: interventionCompletenessShare(record),
        booleanValue: null,
        kind: "numeric",
        unit: "share",
      };
    case "highInterventionShare":
      return {
        numeric: highScoreShare(record.measures, "intervention_score"),
        booleanValue: null,
        kind: "numeric",
        unit: "share",
      };
    case "highActivityShiftShare":
      return {
        numeric: highScoreShare(record.measures, "activity_shift_score"),
        booleanValue: null,
        kind: "numeric",
        unit: "share",
      };
    case "adaptationShare": {
      if (
        record.adaptationCommitmentCount == null ||
        record.commitmentCount === 0
      ) {
        return {
          numeric: null,
          booleanValue: null,
          kind: "numeric",
          unit: "share",
        };
      }
      return {
        numeric: record.adaptationCommitmentCount / record.commitmentCount,
        booleanValue: null,
        kind: "numeric",
        unit: "share",
      };
    }
    case "ownCommitmentShare": {
      if (record.ownCommitmentCount == null || record.commitmentCount === 0) {
        return {
          numeric: null,
          booleanValue: null,
          kind: "numeric",
          unit: "share",
        };
      }
      return {
        numeric: record.ownCommitmentCount / record.commitmentCount,
        booleanValue: null,
        kind: "numeric",
        unit: "share",
      };
    }
    case "explicitTefShare":
      return {
        numeric: explicitTefShare(hits),
        booleanValue: null,
        kind: "numeric",
        unit: "share",
      };
    case "broadWordingShare":
      return {
        numeric: broadWordingShare(record),
        booleanValue: null,
        kind: "numeric",
        unit: "share",
      };
    case "tefMatchRate":
      return {
        numeric: tefMatchRate(record.measures),
        booleanValue: null,
        kind: "numeric",
        unit: "share",
      };
    case "shadowHitCount":
      return {
        numeric: shadowHitCount(record.measures),
        booleanValue: null,
        kind: "numeric",
        unit: "shadows",
      };
    case "companionReferenceCount":
      return {
        numeric: record.companionReferenceCount,
        booleanValue: null,
        kind: "numeric",
        unit: "refs",
      };
    case "emissionFocusGap": {
      const gap = computeEmissionFocusGap(record, sectorEmissions).gapShare;
      return {
        numeric: gap,
        booleanValue: null,
        kind: "numeric",
        unit: "share",
      };
    }
  }
}

export function mergeRegionRecords(
  records: ExploreMunicipalityRecord[],
  regionName: string,
): ExploreMunicipalityRecord {
  const tefHits = records.flatMap((r) => r.tefHits);
  const measures = records.flatMap((r) => r.measures);
  const markdownChars = records.every((r) => r.markdownChars == null)
    ? null
    : records.reduce((s, r) => s + (r.markdownChars ?? 0), 0);
  const climateRelevant = records.every(
    (r) => r.climateRelevantCommitmentCount == null,
  )
    ? null
    : records.reduce((s, r) => s + (r.climateRelevantCommitmentCount ?? 0), 0);
  const climateGroups = records.every(
    (r) => r.climateCommitmentGroupCount == null,
  )
    ? null
    : records.reduce((s, r) => s + (r.climateCommitmentGroupCount ?? 0), 0);
  const adaptation = records.every((r) => r.adaptationCommitmentCount == null)
    ? null
    : records.reduce((s, r) => s + (r.adaptationCommitmentCount ?? 0), 0);
  const own = records.every((r) => r.ownCommitmentCount == null)
    ? null
    : records.reduce((s, r) => s + (r.ownCommitmentCount ?? 0), 0);
  const companions = records.every((r) => r.companionReferenceCount == null)
    ? null
    : records.reduce((s, r) => s + (r.companionReferenceCount ?? 0), 0);
  const climateTargets = records.every((r) => r.climateTargetCount == null)
    ? null
    : records.reduce((s, r) => s + (r.climateTargetCount ?? 0), 0);
  const quantifiedTargets = records.every(
    (r) => r.quantifiedClimateTargetCount == null,
  )
    ? null
    : records.reduce((s, r) => s + (r.quantifiedClimateTargetCount ?? 0), 0);
  return {
    id: `region:${regionName}`,
    name: regionName,
    regionName,
    measures,
    commitmentCount: records.reduce((s, r) => s + r.commitmentCount, 0),
    commitmentSource: records.some(
      (r) => r.commitmentSource === "pipeline-commitments",
    )
      ? "pipeline-commitments"
      : "measures-as-proxy",
    climateRelevantCommitmentCount: climateRelevant,
    climateCommitmentGroupCount: climateGroups,
    adaptationCommitmentCount: adaptation,
    ownCommitmentCount: own,
    companionReferenceCount: companions,
    climateTargetCount: climateTargets,
    quantifiedClimateTargetCount: quantifiedTargets,
    markdownChars,
    tefHits,
    goals: records.flatMap((r) => r.goals),
    documentTitle: null,
    adoptedYear: null,
    sourceUrl: null,
    county: regionName,
    dataSources: [...new Set(records.flatMap((r) => r.dataSources))],
  };
}

export const MAP_KPI_META: Record<
  MapKpiId,
  { label: string; data: string; calculation: string }
> = {
  uniqueCommitments: {
    label: "Extracted commitments",
    data: "Pipeline Commitment rows after extractCommitments (all unique texts). Falls back to unique scored measures when commitment rows are not loaded yet.",
    calculation:
      "Set size of commitment.text. This is before climate / actionable filters and before similar-grouping.",
  },
  climateRelevantCommitments: {
    label: "Climate-relevant commitments",
    data: "Pipeline filterCommitmentsClimate: Commitment.climateRelevant === true.",
    calculation:
      "Row count where climateRelevant is true (null/false are excluded). Still one row per extracted commitment — duplicates have not been grouped yet.",
  },
  climateCommitmentGroups: {
    label: "Climate commitment groups",
    data: "Pipeline groupCommitmentsSimilar, after filterCommitmentsClimate and filterCommitmentsActionable. Uses similarGroupId on climate-relevant + actionable rows.",
    calculation:
      "Count distinct similarGroupId values, plus each climate+actionable commitment that has no group id (a singleton). That is the unique-commitment set the later measure steps see.",
  },
  climateTargetCount: {
    label: "Climate targets",
    data: "Pipeline Commitment.climateTarget === true from classifyCommitmentHistoric (GHG outcome targets: absolute/intensity reductions, net zero, climate neutral, fossil free).",
    calculation:
      "Count of climate-target commitments on the latest plan. Grey = plan not re-run since the climate-target marker shipped.",
  },
  quantifiedClimateTargetCount: {
    label: "Quantified climate targets",
    data: "Climate targets with a % reduction path Explore can score (REDUCE_BY + % / net-zero-like types) and a climateTargetYear.",
    calculation:
      "Subset of climate targets. REACH_LEVEL / absolute-tonne goals are listed in Goal tracking but not counted here.",
  },
  distinctTefs: {
    label: "Distinct TEFs",
    data: "activity_shifts[].transition_element_matches[].stable_id from scored pipeline measures.",
    calculation:
      "Set size of stable_id. Missing match_confidence is inferred from cosine score (≥0.55 high, ≥0.40 mid).",
  },
  distinctTefGroups: {
    label: "TEF groups covered",
    data: "sector_path first segment (e.g. Transport > Mobility > … → Transport).",
    calculation: "Set size of those group labels.",
  },
  tefGroupStrength: {
    label: "TEF strength",
    data: "Match confidence (high=3, mid=2, low=1) on unique measures matched to TEFs, optionally filtered to one group.",
    calculation:
      "Per measure use best confidence among its match rows; Sum(weights) / (3 × unique measures). 1.0 means every matched measure is high-confidence.",
  },
  avgInterventionScore: {
    label: "Avg intervention score",
    data: "measures[].intervention_score (1–7) from scoreMeasures.",
    calculation: "Mean across measures for that municipality.",
  },
  avgActivityShiftScore: {
    label: "Avg activity-shift score",
    data: "measures[].activity_shift_score (1–7).",
    calculation: "Mean across measures for that municipality.",
  },
  planChars: {
    label: "Plan length (markdown)",
    data: "Pipeline plan.markdown character count after Docling.",
    calculation: "markdown.length. Rough page estimate = chars / 3000.",
  },
  climateRelevantShare: {
    label: "Climate-relevant share",
    data: "Pipeline commitments.climateRelevant === true versus all extracted unique texts.",
    calculation: "climate-relevant row count / extracted unique-text count.",
  },
  measureCount: {
    label: "Scored measures",
    data: "ExtractedMeasure rows that have a MeasureScore (after extractMeasures + scoreMeasures).",
    calculation: "Count of scored measures for the municipality.",
  },
  interventionActiveShare: {
    label: "Intervention active share",
    data: "measures[].intervention_type from scoreMeasures (direct / indirect / foundational / none).",
    calculation: "Share where intervention_type is not none.",
  },
  interventionSpecificityShare: {
    label: "Who+what specificity",
    data: "measures[].intervention_who and intervention_what.",
    calculation: "Share where both who and what are filled (not none).",
  },
  interventionCompletenessShare: {
    label: "Who/what/when/how filled",
    data: "measures[].intervention_who, _what, _when, _how from scoreMeasures.",
    calculation:
      "Share of measures where all four slots are filled (not none). Describes plan text completeness — not whether the action will happen.",
  },
  highInterventionShare: {
    label: "High intervention share",
    data: "measures[].intervention_score (1–7).",
    calculation: "Share with intervention_score ≥ 5.",
  },
  highActivityShiftShare: {
    label: "High activity-shift share",
    data: "measures[].activity_shift_score (1–7).",
    calculation: "Share with activity_shift_score ≥ 5.",
  },
  adaptationShare: {
    label: "Adaptation share",
    data: "Commitment.adaptation from filterCommitmentsClimate.",
    calculation:
      "Distinct texts with adaptation === true / extracted unique-text count.",
  },
  ownCommitmentShare: {
    label: "Own commitment share",
    data: "Commitment.originatesFrom (region / national / eu / other).",
    calculation:
      "Distinct texts with empty originatesFrom / extracted unique-text count. Older rows default to empty originatesFrom, so they count as own.",
  },
  explicitTefShare: {
    label: "Explicit TEF share",
    data: "transition_element_matches[].explicit from tePicker judge(), rolled up per unique measure.",
    calculation:
      "Among measures with a judgment: share where any match row is explicit === true. Null when no judged measures.",
  },
  broadWordingShare: {
    label: "Broad wording share",
    data: "Measure-level roll-up of TEF match explicit flags (tePicker judge).",
    calculation:
      "Among measures with ≥1 judged TEF hit: share whose hits are all implied (explicit === false). A measure counts as explicit if any hit is explicit. Higher ≈ broader wording that could fit several actions — not a quality score. Null when no judged measures.",
  },
  tefMatchRate: {
    label: "TEF match rate",
    data: "activity_shifts[].transition_element_matches on scored measures.",
    calculation: "Share of measures with at least one TEF match.",
  },
  shadowHitCount: {
    label: "Shadow TEF measures",
    data: "activity_shifts[].shadowElement after matchTransitionElements.",
    calculation:
      "Count of measures with at least one activity shift attached to a shadow TEF that is not rejected or merged.",
  },
  companionReferenceCount: {
    label: "Companion document refs",
    data: "DocumentReference rows with relationship === companion (deduped by groupId).",
    calculation:
      "Distinct companion groups — signals the plan may be incomplete without its åtgärdsplan/bilaga.",
  },
  emissionFocusGap: {
    label: "Emissions with no measures in the plan",
    data: "Unearth/SMHI sector tonnes (six TEF-mapped buckets) vs scored measures with gate domain or TEF matches in that sector. Prefer climateCommitmentGroups / measures — not raw commitment counts.",
    calculation:
      "Share of mapped emissions in sectors with zero addressing measures. Machinery/product/other excluded. Lower is better. Prototype for website overview maps — see Website visuals view.",
  },
};
