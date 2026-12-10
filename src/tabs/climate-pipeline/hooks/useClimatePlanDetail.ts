import { useState, useEffect, useCallback } from "react";
import { getClimatePlansPipelineApiUrl } from "@/config/api-env";
import { authenticatedFetch } from "@/lib/api-helpers";
import { garboAuthFetch } from "@/lib/garbo-auth-fetch";
import type { PipelineReview } from "./usePipelineReviews";

/** One sentence-level piece the model produced before this commitment's
 * `text` was merged from possibly-several such parts (see
 * commitmentExtraction.ts's merge loop) — kept so a merged commitment can
 * still be searched/verified/highlighted per-part in the PDF even when the
 * merged whole isn't one contiguous excerpt of the document (a gap sits
 * between two parts, e.g. excluded background or a bullet marker). Only
 * `text` is used on this side; the rest of the JSON blob (reasoning
 * fields, etc.) is ignored here. */
export interface ExtractionPart {
  text: string;
}

/** One other cell from this commitment's table row (a responsible party, a
 * deadline, a status column, ...) — see commitmentText.ts's
 * parseTableRowMetadata. `label` falls back to a positional "Column N" when
 * the source table's header cell was blank/malformed. */
export interface TableRowField {
  label: string;
  value: string;
}

export interface Commitment {
  id: string;
  stableId: string;
  /** When the row was created -- tells an add-on run's additions apart
   * (see lib/supplementRun.ts). */
  createdAt?: string;
  section: string;
  text: string;
  context: string;
  type: "TEXT" | "TABLE";
  tableHeader: string | null;
  rowRaw: string | null;
  /** Only ever set when type is "TABLE". Null for a TEXT commitment, a
   * TABLE one with no other non-empty cells, or a row from before this
   * existed. */
  tableMetadata: TableRowField[] | null;
  unverified: boolean;
  /** Null on rows from before this existed. */
  extractionParts: ExtractionPart[] | null;
  // True when the commitment came from a recovered-image block (OCR/AI
  // description of a picture, not verbatim document text) — not findable
  // via the PDF's text layer, so "Find in PDF" won't locate it.
  fromRecoveredImage: boolean;
  // Which other body/bodies, if any, this commitment's target or measure
  // is explicitly said to come from: a municipality can commit to a
  // region's and/or the EU's target/measure rather than its own. Empty
  // array (or null, on rows from before this existed) means nothing else
  // was named.
  originatesFrom: Array<"region" | "national" | "eu" | "other"> | null;
  climateRelevant: boolean | null;
  adaptation: boolean | null;
  climateFilterReason: string | null;
  actionable: boolean | null;
  actionableReason: string | null;
  similarGroupId: string | null;
  theme: string | null;
  // Set by classifyCommitmentHistoric — true only when the commitment
  // reports an already-closed, already-evaluated outcome (e.g. a "Mål att
  // nå år 2020" goal cell paired with a sibling "Utfall år 2020" cell
  // showing the result already happened) rather than a live target.
  // Marked, not filtered -- still shown everywhere else, just flagged.
  historic: boolean | null;
  historicReason: string | null;
  // The explicit calendar year the goal names (whether or not it has
  // passed), and the literal phrase stating it (e.g. "Mål att nå år
  // 2020") -- only ever set alongside historic=true, never guessed when
  // no year is actually stated.
  targetYear: number | null;
  targetYearSource: string | null;
  // Informational marker from classifyCommitmentHistoric's separate
  // possible-goal call: an overarching outcome rather than a concrete
  // action. Never used to filter or match anything; a possible goal can
  // still be an activity shift. Absent/null on plans not re-run since.
  possibleGoal?: boolean | null;
  possibleGoalReason?: string | null;
  // Climate-target marker from classifyCommitmentHistoric's separate call,
  // replacing possibleGoal (which is only still set on older runs): true
  // only for a greenhouse-gas outcome -- an emissions level/reduction, net
  // zero, climate neutrality or a complete fossil-free end state. The other
  // fields describe it (same shape as Garbo's company goals) and are null
  // when climateTarget is false. Informational only. Absent/null on plans
  // not re-run since.
  climateTarget?: boolean | null;
  // True when the plan commits to enabling the outcome ("skapa
  // förutsättningar för att ...") rather than reaching it directly.
  enablingTarget?: boolean | null;
  climateTargetReason?: string | null;
  climateTargetType?:
    | "ABSOLUTE"
    | "INTENSITY"
    | "NET_ZERO"
    | "CLIMATE_NEUTRAL"
    | "FOSSIL_FREE"
    | null;
  targetDirection?: "REDUCE_BY" | "REACH_LEVEL" | null;
  targetValue?: number | null;
  targetUnit?: string | null;
  intensityMetric?: string | null;
  climateTargetYear?: number | null;
  baseYear?: number | null;
  baseYearSource?:
    | "STATED_FOR_TARGET"
    | "PLAN_BASE_YEAR"
    | "PLAN_YEAR"
    | "NOT_STATED"
    | null;
  emissionsBoundary?:
    | "TERRITORIAL"
    | "CONSUMPTION"
    | "MUNICIPAL_ORGANISATION"
    | "NOT_STATED"
    | null;
  targetSector?: string | null;
  targetHorizon?: "NEAR_TERM" | "LONG_TERM" | null;
}

export interface TransitionElementMatch {
  stableId: string;
  shortLabel: string;
  sectorPath: string;
  description?: string;
  score: number;
  matchConfidence: "high" | "mid" | "low";
  matchReasoning?: string;
  // Whether the measure's own text directly names this match (vs. only a
  // reasonable inference) — an LLM judgment, read straight from tePicker's
  // judge() call, not computed from word overlap.
  explicit?: boolean;
  // TEF's own category for this element ("Type Shift", "Resource Shift", …).
  // Compare with the shift's `type` (Prisma enum, e.g. TypeShift).
  activityShiftCategory?: string | null;
  actsOnLabels?: string[];
  shiftsToLabels?: string[];
  // Older runs, from before TEF shipped activityShiftCategory.
  ourShiftType?: string | null;
  legacyExportType?: "shift" | "improve" | null;
  type?: "shift" | "improve" | null;
}

/** Real TEF element the second-pass review found after the primary pass missed it. */
export interface RecoveredTransitionElement {
  stableId: string;
  shortLabel: string;
  sectorPath?: string;
  description?: string;
  score: number;
  activityShiftCategory?: string | null;
  actsOnLabels?: string[];
  shiftsToLabels?: string[];
}

/** Cosine candidates from the TE picker — may lack matchConfidence. */
export interface TransitionElementCandidate {
  stableId: string;
  shortLabel: string;
  sectorPath?: string;
  description?: string;
  score: number;
  activityShiftCategory?: string | null;
  actsOnLabels?: string[];
  shiftsToLabels?: string[];
  ourShiftType?: string | null;
  legacyExportType?: "shift" | "improve" | null;
  type?: "shift" | "improve" | null;
}

/** Shadow taxonomy element the reviewer attached when the real TEF had a gap. */
export interface ShadowTransitionElementRef {
  id: string;
  shortLabel: string;
  description: string;
  activityShiftCategory: string;
  sectorPath: string | null;
  status: string;
}

export type DocumentReferenceRelationship =
  | "companion"
  | "related"
  | "initiative";

export interface DocumentReference {
  id: string;
  section: string;
  name: string;
  quote: string;
  url: string | null;
  relationship: DocumentReferenceRelationship;
  reasoning: string;
  /** Set by groupDocumentReferences — rows sharing a value name the same
   * underlying document, mentioned in different sections. Null if this
   * reference had no duplicate. */
  groupId: string | null;
}

export interface ActivityShift {
  id: string;
  activity: string;
  shiftFrom: string;
  shiftTo: string;
  need: string;
  type: string;
  typeReasoning: string;
  score: number;
  reasoning: string;
  transitionElementMatches: TransitionElementMatch[];
  transitionElementCandidates?: TransitionElementCandidate[] | null;
  transitionElementSuggestedNew?: {
    shortLabel: string;
    description: string;
  } | null;
  // Outcome of tePicker's domain-specificity gate and structural grouping
  // step — "match_is_specific" | "multiple_specific_matches" |
  // "match_is_too_narrow" | "match_is_ambiguous" | "no_match_found". A
  // shift matched before these were renamed may still carry the old bare
  // names ("specific"/"too_narrow"/etc) -- see tef-match-display.ts's
  // normalizeGroupKind. transitionElementGroupLabel carries the
  // broader-category label for "match_is_too_narrow"/"match_is_ambiguous"
  // results (e.g. the shared sector ancestor, or the broader TE that
  // should exist instead).
  transitionElementGateDomain?: string | null;
  transitionElementGroupKind?: string | null;
  transitionElementGroupLabel?: string | null;
  // Second-pass review, only present when the primary outcome was weak
  // (no_match_found / match_is_too_narrow / match_is_ambiguous). See
  // reviewWeakMatch.ts.
  aiReviewCategory?: string | null;
  aiReviewExplanation?: string | null;
  aiRecoveredMatch?: RecoveredTransitionElement | null;
  shadowElementId?: string | null;
  shadowElement?: ShadowTransitionElementRef | null;
}

export interface MeasureScore {
  id: string;
  activity: string;
  activityShiftScore: number;
  interventionWho: string;
  interventionWhen: string;
  interventionWhat: string;
  interventionHow: string;
  interventionScore: number;
  interventionReasoning: string;
  interventionType: string;
  activityShifts: ActivityShift[];
}

export interface ExtractedMeasure {
  id: string;
  measureText: string;
  climateRelevanceScore: "high" | "mid" | "low";
  score: MeasureScore | null;
  createdAt?: string;
}

/** A picture docling recovered from the source PDF — its layout model
 * drops OCR text found inside picture-classified regions otherwise (see
 * climate-plans-pipeline's RecoveredImage). description/ocrText already
 * got folded into `markdown` in the picture's place; this is kept
 * separately so a reviewer can see which actual image a given
 * description/commitment (see Commitment.fromRecoveredImage) came from.
 * thumbnail is a small (400px max dim) base64 JPEG, no data-URI prefix —
 * good for "is this the right picture", not for reading fine print at
 * high zoom. */
export interface RecoveredImage {
  id: string;
  pictureIndex: number;
  page: number | null;
  description: string | null;
  ocrText: string | null;
  thumbnail: string;
  /** False when the picture had too little OCR-recognized text to be
   * worth a VLM call (skipped entirely to save the cost, not a failure).
   * Kept on every row, not just ones with a description/ocrText, so a
   * reviewer can audit whether this gate is catching the right pictures. */
  hasText: boolean;
  /** ISO timestamp of when the VLM description was actually generated --
   * for a cache hit, that's the ORIGINAL call, possibly from a much
   * earlier rerun, not now. Null for an OCR-only row (no VLM call ever
   * happened) and for rows from before this field existed. */
  describedAt: string | null;
  /** Set only when a VLM call was actually attempted (hasText was true)
   * and failed -- distinguishes a real failure from "no VLM call was
   * needed" (hasText false), both of which otherwise look identical
   * (description null, describedAt null). */
  vlmError: string | null;
}

export interface ClimatePlanDetail {
  id: string;
  url: string;
  extractedMunicipalityName: string | null;
  municipality: { id: string; name: string } | null;
  status: string;
  /** Extracted alongside the municipality name, from the same document —
   * lets this specific document be told apart from the municipality's
   * other ones (its klimatplan vs. a companion åtgärdsplan, ...). */
  documentTitle: string | null;
  documentDescription: string | null;
  adoptedAt: string | null;
  adoptedAtText: string | null;
  coveragePeriodStart: number | null;
  coveragePeriodEnd: number | null;
  coveragePeriodText: string | null;
  /** The full source document docling parsed — the same text every
   * commitment is verified/highlighted against. Null on a plan from before
   * this was persisted, or one whose markdown hasn't been fetched yet. */
  markdown: string | null;
  /** Debug view only — `markdown` with "[SYSTEM NOTE: ...]" markers
   * inserted wherever a heading is immediately preceded by a bare-number
   * decorative image (see annotateNumberedGoalHeadings in
   * commitmentText.ts). Computed fresh on every fetch, never stored —
   * shows exactly what chunking/extraction actually sees, but is never
   * itself used for verification. */
  annotatedMarkdown: string | null;
  commitments: Commitment[];
  documentReferences: DocumentReference[];
  extractedMeasures: ExtractedMeasure[];
  reviews?: PipelineReview[];
  recoveredImages: RecoveredImage[];
}

export interface ApprovedPlan {
  id: string;
  url: string;
  municipalityId: string;
  municipalityName: string;
  status: string;
}

export interface UpdatedPlanMunicipality extends ApprovedPlan {
  extractedMunicipalityName: string;
}

/** Confirms (or corrects, via municipalityName) extractMunicipality's
 * guess — upserts a real Municipality row by that name (reusing one that
 * already exists for it) and links this plan to it. This is what lets
 * two plans for the same municipality (a klimatplan and a companion
 * document, run separately) end up sharing one real Municipality
 * relation rather than just matching on a loose name string. */
export async function approvePlan(
  planId: string,
  municipalityName?: string,
): Promise<ApprovedPlan> {
  const trimmed = municipalityName?.trim();
  const res = await authenticatedFetch(
    `${getClimatePlansPipelineApiUrl()}/plans/${planId}/approve`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(trimmed ? { municipalityName: trimmed } : {}),
    },
  );
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `${res.status} ${res.statusText}`);
  }
  return (await res.json()) as ApprovedPlan;
}

/** Writes a corrected (or previously-null) municipality name onto the plan,
 * upserts/links the Municipality row, and marks the plan APPROVED. Used
 * from the extractMunicipality step editor — QA SUGGESTED_FIX reviews are
 * overlay-only and do not mutate ClimatePlan on their own. */
export async function updatePlanMunicipality(
  planId: string,
  municipalityName: string,
): Promise<UpdatedPlanMunicipality> {
  const trimmed = municipalityName.trim();
  if (!trimmed) {
    throw new Error("Municipality name cannot be empty");
  }
  const res = await authenticatedFetch(
    `${getClimatePlansPipelineApiUrl()}/plans/${planId}/municipality`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ municipalityName: trimmed }),
    },
  );
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `${res.status} ${res.statusText}`);
  }
  return (await res.json()) as UpdatedPlanMunicipality;
}

export function useClimatePlanDetail(planId: string | null) {
  const [detail, setDetail] = useState<ClimatePlanDetail | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchDetail = useCallback(async () => {
    if (!planId) return;
    setIsLoading(true);
    try {
      const res = await garboAuthFetch(
        `${getClimatePlansPipelineApiUrl()}/plans/${planId}`,
      );
      if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
      setDetail((await res.json()) as ClimatePlanDetail);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load plan");
    } finally {
      setIsLoading(false);
    }
  }, [planId]);

  useEffect(() => {
    setDetail(null);
    fetchDetail();
  }, [fetchDetail]);

  return { detail, isLoading, error, refresh: fetchDetail };
}
