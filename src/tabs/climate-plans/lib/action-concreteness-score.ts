/**
 * Action specification score (Website visuals v2).
 *
 * Primary score = who / what / when / how completeness of the most specific
 * measure per activity shift (from → to), averaged across shifts. Mirrors
 * climate-plans-pipeline `websiteContentKpis.ts`.
 * Framework directness (TEF explicit vs implied) is reported beside it.
 * Combined (slots × implied-only 0.85 trim) is kept as an experimental
 * comparison so we can see impact — not as the published primary.
 *
 * Measures what the plan *text* specifies — not ambition, impact, or quality.
 * Methodology version is frozen in ACTION_CONCRETENESS_METHOD_VERSION.
 */

import type { ExploreMunicipalityRecord, TefHit } from "./explore-types";
import type { Measure } from "./measures-types";

/** Bump when weights, gates, or aggregation change. */
export const ACTION_CONCRETENESS_METHOD_VERSION = "v3-transition-best-2026-12";

/** Slot weights sum to 1. WHAT dominates; HOW next; WHO and WHEN equal. */
export const SLOT_WEIGHTS = {
  what: 0.35,
  how: 0.25,
  who: 0.2,
  when: 0.2,
} as const;

/**
 * Experimental combined score only: implied-only measures keep this fraction
 * of their slot score (15% max deduction). Not applied to the primary score.
 */
export const IMPLIED_ONLY_BROADNESS_FACTOR = 0.85;

export type ConcretenessBand = "concrete" | "partial" | "vague" | "unscored";
export type EvidenceVolume = "limited" | "moderate" | "broad" | "none";
export type MeasureWording =
  | "explicit"
  | "implied-only"
  | "unjudged"
  | "no-tef";

export interface MeasureConcretenessBreakdown {
  measureText: string;
  who: 0 | 1;
  what: 0 | 1;
  when: 0 | 1;
  how: 0 | 1;
  slotScore: number;
  wording: MeasureWording;
  broadnessFactor: number;
  /** Primary: slots only (0–100). */
  score: number;
  /** Experimental: slots × implied-only trim (0–100). */
  combinedScore: number;
}

/** Most specific measure for one distinct from → to activity shift. */
export interface TransitionClarity {
  /** Normalized from→to key (lowercase, collapsed whitespace). */
  key: string;
  transition: string;
  measureCount: number;
  best: MeasureConcretenessBreakdown;
}

export interface ActionConcretenessResult {
  methodVersion: string;
  measureCount: number;
  /** Distinct from → to shifts that were scored. */
  transitionCount: number;
  /** Best measure per shift, highest score first. */
  transitions: TransitionClarity[];
  /**
   * Primary municipal average: mean of the best who/what/when/how score per
   * activity shift (0–100). Null when no measure names a from → to shift.
   */
  score: number | null;
  /** Experimental average with implied-only 0.85 trim. */
  combinedScore: number | null;
  /**
   * Share of judged TEF-matched actions whose measure text directly names
   * the matched transition (explicit). Null when nothing was judged.
   */
  directWordingShare: number | null;
  /** Share of shifts whose best measure has all four slots filled. */
  fullSpecShare: number | null;
  band: ConcretenessBand;
  evidenceVolume: EvidenceVolume;
  whoRate: number | null;
  whatRate: number | null;
  whenRate: number | null;
  howRate: number | null;
  /** Average points contributed by each slot (0–100 scale). */
  slotPoints: {
    who: number | null;
    what: number | null;
    when: number | null;
    how: number | null;
  };
  /** Average points the experimental trim would remove vs primary. */
  broadnessPointsLost: number | null;
  judgedMeasureCount: number;
  impliedOnlyCount: number;
  explicitCount: number;
  impliedOnlyShare: number | null;
  /** Share of TEF-matched measures that carry an explicit/implied label. */
  judgedCoverageShare: number | null;
  /**
   * True when TEF wording labels cover <80% of matched measures — flags the
   * experimental combined / direct-wording views, not the primary slot score.
   */
  provisional: boolean;
  measures: MeasureConcretenessBreakdown[];
  headlineEn: string;
  summaryEn: string;
}

function fieldFilled(value: string | null | undefined): boolean {
  return Boolean(
    value && value.trim() && value.trim().toLowerCase() !== "none",
  );
}

function hitsForMeasure(measure: Measure, allHits: TefHit[]): TefHit[] {
  const text = measure.measure_text?.trim() ?? "";
  if (!text) return [];
  return allHits.filter((h) => (h.measureText ?? "").trim() === text);
}

/**
 * Explicit if any judged catalogue hit is explicit; implied-only when every
 * judged hit is implied. Runtime-shadow hits are ignored for wording (they are
 * gap proposals, not plan wording). Missing labels → unjudged.
 *
 * Pipeline meaning of explicit: the measure's own text directly names this
 * TEF's destination/mechanism (or a synonym / specific instance). Implied
 * means the match is a reasonable inference, or the text names a broad
 * category while this TEF is one of many equally plausible siblings — not
 * necessarily that who/what/when/how are missing.
 */
export function classifyMeasureWording(
  measure: Measure,
  allHits: TefHit[],
): MeasureWording {
  const hits = hitsForMeasure(measure, allHits).filter(
    (h) => (h.source ?? "official") !== "runtime-shadow",
  );
  if (hits.length === 0) return "no-tef";
  const judged = hits.filter((h) => typeof h.explicit === "boolean");
  if (judged.length === 0) return "unjudged";
  if (judged.some((h) => h.explicit === true)) return "explicit";
  return "implied-only";
}

export function scoreMeasureConcreteness(
  measure: Measure,
  allHits: TefHit[],
): MeasureConcretenessBreakdown {
  const who = fieldFilled(measure.intervention_who) ? 1 : 0;
  const what = fieldFilled(measure.intervention_what) ? 1 : 0;
  const when = fieldFilled(measure.intervention_when) ? 1 : 0;
  const how = fieldFilled(measure.intervention_how) ? 1 : 0;

  // No identifiable action content → zero (prevents actor+year targets scoring high).
  let slotScore =
    SLOT_WEIGHTS.who * who +
    SLOT_WEIGHTS.what * what +
    SLOT_WEIGHTS.when * when +
    SLOT_WEIGHTS.how * how;
  if (what === 0) slotScore = 0;

  const wording = classifyMeasureWording(measure, allHits);
  const broadnessFactor =
    wording === "implied-only" ? IMPLIED_ONLY_BROADNESS_FACTOR : 1;
  const score = 100 * slotScore;
  const combinedScore = 100 * slotScore * broadnessFactor;

  return {
    measureText: measure.measure_text ?? "",
    who: who as 0 | 1,
    what: what as 0 | 1,
    when: when as 0 | 1,
    how: how as 0 | 1,
    slotScore,
    wording,
    broadnessFactor,
    score,
    combinedScore,
  };
}

function bandFor(score: number | null, n: number): ConcretenessBand {
  if (n === 0 || score == null) return "unscored";
  if (score >= 70) return "concrete";
  if (score >= 35) return "partial";
  return "vague";
}

function evidenceFor(n: number): EvidenceVolume {
  if (n === 0) return "none";
  if (n < 5) return "limited";
  if (n < 20) return "moderate";
  return "broad";
}

export function transitionOf(shift: {
  shift_from?: string | null;
  shift_to?: string | null;
}): { key: string; label: string } | null {
  if (!fieldFilled(shift.shift_from) || !fieldFilled(shift.shift_to)) {
    return null;
  }
  // Collapse inner whitespace (incl. newlines/NBSP) so spacing never splits a shift.
  const from = shift.shift_from!.trim().replace(/\s+/g, " ");
  const to = shift.shift_to!.trim().replace(/\s+/g, " ");
  return {
    key: `${from.toLowerCase()}→${to.toLowerCase()}`,
    label: `${from} → ${to}`,
  };
}

/**
 * Group measures by distinct from → to shift and keep the highest-scoring
 * measure per group (first in plan order on ties). A measure with several
 * shifts joins each group once; measures with no complete shift are skipped.
 */
export function bestMeasurePerTransition(
  measures: Measure[],
  breakdowns: MeasureConcretenessBreakdown[],
): TransitionClarity[] {
  const groups = new Map<
    string,
    { key: string; label: string; members: Set<number>; best: number }
  >();
  measures.forEach((measure, index) => {
    for (const shift of measure.activity_shifts ?? []) {
      const t = transitionOf(shift);
      if (!t) continue;
      const group = groups.get(t.key);
      if (!group) {
        groups.set(t.key, {
          key: t.key,
          label: t.label,
          members: new Set([index]),
          best: index,
        });
        continue;
      }
      group.members.add(index);
      if (breakdowns[index]!.score > breakdowns[group.best]!.score) {
        group.best = index;
      }
    }
  });
  return [...groups.values()]
    .map((g) => ({
      key: g.key,
      transition: g.label,
      measureCount: g.members.size,
      best: breakdowns[g.best]!,
    }))
    .sort(
      (a, b) =>
        b.best.score - a.best.score ||
        a.transition.localeCompare(b.transition, "sv"),
    );
}

export function computeActionConcreteness(
  record: ExploreMunicipalityRecord,
): ActionConcretenessResult {
  const allBreakdowns = record.measures.map((m) =>
    scoreMeasureConcreteness(m, record.tefHits),
  );
  const n = allBreakdowns.length;
  const transitions = bestMeasurePerTransition(record.measures, allBreakdowns);
  const breakdowns = transitions.map((t) => t.best);
  const t = transitions.length;

  // Framework directness / provisional stay measure-level (all actions).
  const impliedOnlyCount = allBreakdowns.filter(
    (b) => b.wording === "implied-only",
  ).length;
  const explicitCount = allBreakdowns.filter(
    (b) => b.wording === "explicit",
  ).length;
  const withTef = allBreakdowns.filter((b) => b.wording !== "no-tef").length;
  const judgedMeasureCount = allBreakdowns.filter(
    (b) => b.wording === "explicit" || b.wording === "implied-only",
  ).length;
  const judgedCoverageShare =
    withTef === 0 ? null : judgedMeasureCount / withTef;
  const impliedOnlyShare =
    judgedMeasureCount === 0 ? null : impliedOnlyCount / judgedMeasureCount;
  const directWordingShare =
    judgedMeasureCount === 0 ? null : explicitCount / judgedMeasureCount;

  // Flag thin or incomplete label coverage, including small samples
  // (n < 3 judged) that would otherwise look definitive.
  const provisional =
    withTef > 0 &&
    (judgedCoverageShare == null ||
      judgedCoverageShare < 0.8 ||
      judgedMeasureCount < 3);

  if (t === 0) {
    return {
      methodVersion: ACTION_CONCRETENESS_METHOD_VERSION,
      measureCount: n,
      transitionCount: 0,
      transitions: [],
      score: null,
      combinedScore: null,
      directWordingShare,
      fullSpecShare: null,
      band: "unscored",
      evidenceVolume: "none",
      whoRate: null,
      whatRate: null,
      whenRate: null,
      howRate: null,
      slotPoints: { who: null, what: null, when: null, how: null },
      broadnessPointsLost: null,
      judgedMeasureCount,
      impliedOnlyCount,
      explicitCount,
      impliedOnlyShare,
      judgedCoverageShare,
      provisional,
      measures: allBreakdowns,
      headlineEn:
        n === 0
          ? "No plan actions to score yet."
          : "No activity shifts (from → to) to score yet.",
      summaryEn:
        n === 0
          ? "We have not found scored actions in this plan extract yet — the detail score is blank, not zero."
          : `${n} action${n === 1 ? "" : "s"} found, but none name a from → to activity shift — the detail score is blank, not zero.`,
    };
  }

  const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const score = mean(breakdowns.map((b) => b.score));
  const combinedScore = mean(breakdowns.map((b) => b.combinedScore));
  const whoRate = mean(breakdowns.map((b) => b.who));
  const whatRate = mean(breakdowns.map((b) => b.what));
  const whenRate = mean(breakdowns.map((b) => b.when));
  const howRate = mean(breakdowns.map((b) => b.how));
  const fullSpecShare = mean(
    breakdowns.map((b) =>
      b.who === 1 && b.what === 1 && b.when === 1 && b.how === 1 ? 1 : 0,
    ),
  );

  // Gated slot contributions: what-empty measures contribute 0 to every bar,
  // so the bars sum to the primary municipal score.
  const gatedPoints = breakdowns.map((b) => {
    if (b.what === 0) return { who: 0, what: 0, when: 0, how: 0 };
    return {
      who: 100 * SLOT_WEIGHTS.who * b.who,
      what: 100 * SLOT_WEIGHTS.what * b.what,
      when: 100 * SLOT_WEIGHTS.when * b.when,
      how: 100 * SLOT_WEIGHTS.how * b.how,
    };
  });
  const slotPoints = {
    who: mean(gatedPoints.map((p) => p.who)),
    what: mean(gatedPoints.map((p) => p.what)),
    when: mean(gatedPoints.map((p) => p.when)),
    how: mean(gatedPoints.map((p) => p.how)),
  };

  const broadnessPointsLost = Math.max(0, score - combinedScore);

  const rounded = Math.round(score);
  const headlineEn = `Climate Plan Clarity: ${rounded}/100 (best action across ${t} activity shift${t === 1 ? "" : "s"}, from ${n} action${n === 1 ? "" : "s"}).`;
  const summaryEn = [
    `Each shift is represented by its most specific action, scored ${Math.round(SLOT_WEIGHTS.what * 100)} for what, ${Math.round(SLOT_WEIGHTS.how * 100)} for how, ${Math.round(SLOT_WEIGHTS.who * 100)} for who, ${Math.round(SLOT_WEIGHTS.when * 100)} for when.`,
    judgedMeasureCount === 0
      ? "No clear vs inferred framework labels yet — framework directness is blank."
      : `${explicitCount} of ${judgedMeasureCount} labelled actions name their matched theme directly (${Math.round((directWordingShare ?? 0) * 100)}% direct).`,
    broadnessPointsLost > 0.05
      ? `Experimental combined score (slots × ${Math.round(IMPLIED_ONLY_BROADNESS_FACTOR * 100)}% when only inferred matches) averages ${Math.round(combinedScore)}/100 — ${broadnessPointsLost.toFixed(1)} pts below primary.`
      : "Experimental combined score matches the primary here (no implied-only trim applied).",
    "This describes plan wording detail — not ambition or expected impact.",
  ].join(" ");

  return {
    methodVersion: ACTION_CONCRETENESS_METHOD_VERSION,
    measureCount: n,
    transitionCount: t,
    transitions,
    score,
    combinedScore,
    directWordingShare,
    fullSpecShare,
    band: bandFor(score, t),
    evidenceVolume: evidenceFor(t),
    whoRate,
    whatRate,
    whenRate,
    howRate,
    slotPoints,
    broadnessPointsLost,
    judgedMeasureCount,
    impliedOnlyCount,
    explicitCount,
    impliedOnlyShare,
    judgedCoverageShare,
    provisional,
    measures: allBreakdowns,
    headlineEn,
    summaryEn,
  };
}

export function concretenessBandLabel(band: ConcretenessBand): string {
  switch (band) {
    case "concrete":
      return "Most details stated";
    case "partial":
      return "Some details stated";
    case "vague":
      return "Few details stated";
    case "unscored":
      return "Not scored";
  }
}

export function evidenceVolumeLabel(volume: EvidenceVolume): string {
  switch (volume) {
    case "none":
      return "No activity shifts yet";
    case "limited":
      return "Based on few shifts";
    case "moderate":
      return "Based on some shifts";
    case "broad":
      return "Based on many shifts";
  }
}

export function formatConcretenessScore(score: number | null): string {
  if (score == null) return "—";
  return String(Math.round(score));
}

export function formatSharePercent(share: number | null): string {
  if (share == null) return "—";
  return `${Math.round(share * 100)}%`;
}
