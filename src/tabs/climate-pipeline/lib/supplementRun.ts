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
