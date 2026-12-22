import type { PipelineStepRun } from "../hooks/useClimatePipelinePlans";

/** The pipeline's add-on run (climate-plans-pipeline's
 * supplementCommitments): extracts the plan again and only ADDS the
 * commitments it doesn't have yet; the rest of the pipeline then runs on
 * those alone. Nothing existing is deleted or renumbered. */
export const SUPPLEMENT_STEP = "supplementCommitments";

/** Slack for clock and write timing: the worker creates its rows just
 * before the step is marked completed. */
const WINDOW_SLACK_MS = 5_000;

/** The commitments a finished add-on run added: the ones created while
 * its step ran. The pipeline keeps no list of them, but an add-on run only
 * ever creates rows and never touches existing ones, so this window is
 * exactly its additions. Empty while the run is still going, and once a
 * later full run has replaced the plan's commitments (those are newer). */
export function commitmentsAddedInRun<T extends { createdAt?: string }>(
  commitments: T[],
  run:
    | Pick<PipelineStepRun, "status" | "startedAt" | "completedAt">
    | undefined,
): T[] {
  if (!run || run.status !== "completed" || !run.completedAt) return [];
  const from = new Date(run.startedAt).getTime();
  const to = new Date(run.completedAt).getTime() + WINDOW_SLACK_MS;
  return commitments.filter((c) => {
    if (!c.createdAt) return false;
    const t = new Date(c.createdAt).getTime();
    return t >= from && t <= to;
  });
}

/** "C116–C173" for a list of stableIds ("sundbyberg_C116", ...). */
export function stableIdRange(stableIds: string[]): string | null {
  const numbers = stableIds
    .map((id) => /_C(\d+)$/.exec(id)?.[1])
    .filter((n): n is string => n != null)
    .map(Number)
    .sort((a, b) => a - b);
  if (numbers.length === 0) return null;
  const fmt = (n: number) => `C${String(n).padStart(3, "0")}`;
  const first = numbers[0]!;
  const last = numbers[numbers.length - 1]!;
  return first === last ? fmt(first) : `${fmt(first)}–${fmt(last)}`;
}

/** What the plan's add-on runs added, as ids: commitments created by each
 * completed supplementCommitments step, and measures created by the
 * extractMeasures step that ran on those (the first one started after the
 * add-on run; a later full run's measures are newer and replace them).
 * Rows a later full run replaced are gone from the plan, so they never
 * show up here. Null when the plan has no surviving add-on additions. */
export function addOnAdditions(
  steps: Pick<
    PipelineStepRun,
    "step" | "status" | "startedAt" | "completedAt"
  >[],
  commitments: { id: string; createdAt?: string }[],
  measures: { id: string; createdAt?: string }[],
): { commitmentIds: Set<string>; measureIds: Set<string> } | null {
  const commitmentIds = new Set<string>();
  const measureIds = new Set<string>();
  const measureRuns = steps
    .filter((s) => s.step === "extractMeasures")
    .sort(
      (a, b) =>
        new Date(a.startedAt).getTime() - new Date(b.startedAt).getTime(),
    );
  for (const run of steps.filter((s) => s.step === SUPPLEMENT_STEP)) {
    const added = commitmentsAddedInRun(commitments, run);
    if (added.length === 0) continue;
    for (const c of added) commitmentIds.add(c.id);
    const startedAt = new Date(run.startedAt).getTime();
    const measureRun = measureRuns.find(
      (m) => new Date(m.startedAt).getTime() >= startedAt,
    );
    for (const m of commitmentsAddedInRun(measures, measureRun))
      measureIds.add(m.id);
  }
  return commitmentIds.size > 0 ? { commitmentIds, measureIds } : null;
}

/** The plan detail narrowed to what add-on runs added, so every step view
 * can show only those rows. Activity shifts and TEF matches live on the
 * measures, so they follow along. */
export function onlyAddOnAdditions<
  D extends {
    commitments: { id: string }[];
    extractedMeasures: { id: string }[];
  },
>(
  detail: D,
  additions: { commitmentIds: Set<string>; measureIds: Set<string> },
): D {
  return {
    ...detail,
    commitments: detail.commitments.filter((c) =>
      additions.commitmentIds.has(c.id),
    ),
    extractedMeasures: detail.extractedMeasures.filter((m) =>
      additions.measureIds.has(m.id),
    ),
  };
}
