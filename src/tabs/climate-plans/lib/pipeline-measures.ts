// Bridges climate-plans-pipeline's live output into MunicipalityMeasures[]
// for ClimatePlansExplorer and the explore dataset.

import { getClimatePlansPipelineApiUrl } from "@/config/api-env";
import { garboAuthFetch } from "@/lib/garbo-auth-fetch";
import { mapPool } from "./explore-plans-api";
import type {
  Measure,
  ActivityShift,
  MunicipalityMeasures,
} from "./measures-types";

// ── Raw API response shapes (climate-plans-pipeline's GET /plans, /plans/:id) ──

interface ApiPipelineStepRun {
  step: string;
  status: "running" | "completed" | "failed";
}

interface ApiPlanListItem {
  id: string;
  municipality: { name: string } | null;
  extractedMunicipalityName: string | null;
  pipelineSteps: ApiPipelineStepRun[];
}

interface ApiTransitionElementMatch {
  stableId: string;
  shortLabel: string;
  description: string;
  sectorPath: string;
  score: number;
  matchConfidence: "high" | "mid" | "low";
  /** Present on matches from tePicker's judge() call; absent on older runs. */
  explicit?: boolean;
}

interface ApiTransitionElementCandidate {
  stableId: string;
  shortLabel: string;
  description: string;
  sectorPath: string;
  score: number;
}

interface ApiActivityShift {
  activity: string;
  shiftFrom: string;
  shiftTo: string;
  need: string;
  type: string;
  typeReasoning: string;
  score: number;
  reasoning: string;
  transitionElementMatches: ApiTransitionElementMatch[];
  transitionElementCandidates: ApiTransitionElementCandidate[];
  transitionElementSuggestedNew?: {
    shortLabel: string;
    description: string;
  } | null;
  transitionElementGateDomain?: string | null;
  shadowElement?: {
    id: string;
    status?: string | null;
    shortLabel?: string | null;
    description?: string | null;
    sectorPath?: string | null;
  } | null;
  shadowElementId?: string | null;
}

interface ApiMeasureScore {
  activity: string;
  activityShiftScore: number;
  interventionWho: string;
  interventionWhen: string;
  interventionWhat: string;
  interventionHow: string;
  interventionScore: number;
  interventionReasoning: string;
  interventionType: string;
  activityShifts: ApiActivityShift[];
}

interface ApiExtractedMeasure {
  measureText: string;
  score: ApiMeasureScore | null;
}

interface ApiPlanDetail extends ApiPlanListItem {
  extractedMeasures: ApiExtractedMeasure[];
}

// Prisma's ScoreShiftType enum has no spaces (TypeShift); the explorer's UI
// (and the original prompt_score_v1.py output it was built around) expects
// the space-separated label ("Type Shift").
const SHIFT_TYPE_LABELS: Record<string, string> = {
  TypeShift: "Type Shift",
  ResourceShift: "Resource Shift",
  UtilisationShift: "Utilisation Shift",
  WorkEfficiencyShift: "Work Efficiency Shift",
  ResourceEfficiencyShift: "Resource Efficiency Shift",
  CarbonShift: "Carbon Shift",
};

function toExplorerShift(shift: ApiActivityShift): ActivityShift {
  return {
    activity: shift.activity,
    shift_from: shift.shiftFrom,
    shift_to: shift.shiftTo,
    need: shift.need,
    type: SHIFT_TYPE_LABELS[shift.type] ?? shift.type,
    type_reasoning: shift.typeReasoning,
    score: shift.score,
    reasoning: shift.reasoning,
    transition_element_matches: shift.transitionElementMatches.map((m) => ({
      stable_id: m.stableId,
      short_label: m.shortLabel,
      description: m.description,
      sector_path: m.sectorPath,
      match_confidence: m.matchConfidence,
      ...(typeof m.explicit === "boolean" ? { explicit: m.explicit } : {}),
    })),
    transition_element_candidates: shift.transitionElementCandidates.map(
      (c) => ({
        stable_id: c.stableId,
        short_label: c.shortLabel,
        description: c.description,
        sector_path: c.sectorPath,
        score: c.score,
      }),
    ),
    ...(shift.transitionElementSuggestedNew
      ? {
          transition_element_suggested_new: {
            short_label: shift.transitionElementSuggestedNew.shortLabel,
            description: shift.transitionElementSuggestedNew.description,
          },
        }
      : {}),
    transition_element_gate_domain: shift.transitionElementGateDomain ?? null,
    shadow_element_id: shift.shadowElement?.id ?? shift.shadowElementId ?? null,
    shadow_element_status: shift.shadowElement?.status ?? null,
    shadow_element_short_label: shift.shadowElement?.shortLabel ?? null,
    shadow_element_description: shift.shadowElement?.description ?? null,
    shadow_element_sector_path: shift.shadowElement?.sectorPath ?? null,
  };
}

function toExplorerMeasure(m: ApiExtractedMeasure): Measure {
  const score = m.score;
  return {
    measure_text: m.measureText,
    activity: score?.activity ?? "none",
    activity_shift_score: score?.activityShiftScore ?? 1,
    activity_shifts: (score?.activityShifts ?? []).map(toExplorerShift),
    intervention_who: score?.interventionWho ?? "none",
    intervention_when: score?.interventionWhen ?? "none",
    intervention_what: score?.interventionWhat ?? "none",
    intervention_how: score?.interventionHow ?? "none",
    intervention_score: score?.interventionScore ?? 1,
    intervention_reasoning: score?.interventionReasoning ?? "",
    intervention_type: score?.interventionType ?? "none",
  };
}

/** Parallel GET /plans/:id requests -- keep low to bound API peak memory. */
const PLAN_DETAIL_CONCURRENCY = 2;

/** Fetches every plan that's been through scoreMeasures and returns them as
 * MunicipalityMeasures[]. Returns [] (not a thrown error) if the pipeline
 * API is unreachable. */
export async function fetchPipelineMeasures(): Promise<MunicipalityMeasures[]> {
  const base = getClimatePlansPipelineApiUrl();
  try {
    const res = await garboAuthFetch(`${base}/plans`);
    if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
    const plans = (await res.json()) as ApiPlanListItem[];

    const scored = plans.filter((p) =>
      p.pipelineSteps.some(
        (s) => s.step === "scoreMeasures" && s.status === "completed",
      ),
    );

    // A few at a time: each GET /plans/:id is a whole plan (markdown,
    // reviews, every measure with its shifts), and firing them all at once
    // ran the API out of heap.
    const details = await mapPool(
      scored,
      PLAN_DETAIL_CONCURRENCY,
      async (p) => {
        const detailRes = await garboAuthFetch(`${base}/plans/${p.id}`);
        if (!detailRes.ok) return null;
        return (await detailRes.json()) as ApiPlanDetail;
      },
    );

    return details
      .filter((d): d is ApiPlanDetail => d !== null)
      .map((plan) => {
        const measures = plan.extractedMeasures
          .filter((m) => m.score !== null)
          .map(toExplorerMeasure);
        return {
          id: plan.id,
          name:
            plan.municipality?.name ??
            plan.extractedMunicipalityName ??
            plan.id,
          measures,
        };
      })
      .filter((m) => m.measures.length > 0);
  } catch (err) {
    console.warn("[pipeline-measures] climate-plans-pipeline unreachable", err);
    return [];
  }
}
