import { describe, expect, it } from "vitest";
import {
  SUPPLEMENT_STEP,
  addOnAdditions,
  commitmentsAddedInRun,
  onlyAddOnAdditions,
  stableIdRange,
} from "./supplementRun";

const run = {
  status: "completed" as const,
  startedAt: "2026-12-10T12:00:00.000Z",
  completedAt: "2026-12-10T12:05:00.000Z",
};

describe("commitmentsAddedInRun", () => {
  const commitments = [
    { id: "old", createdAt: "2026-12-08T08:49:00.000Z" },
    { id: "new1", createdAt: "2026-12-10T12:04:59.000Z" },
    { id: "new2", createdAt: "2026-12-10T12:05:02.000Z" },
    { id: "later-full-run", createdAt: "2026-12-11T09:00:00.000Z" },
    { id: "no-date" },
  ];

  it("returns the commitments created while the run's step ran", () => {
    expect(commitmentsAddedInRun(commitments, run).map((c) => c.id)).toEqual([
      "new1",
      "new2",
    ]);
  });

  it("returns nothing for a run that hasn't finished", () => {
    expect(
      commitmentsAddedInRun(commitments, {
        ...run,
        status: "running",
        completedAt: null,
      }),
    ).toEqual([]);
    expect(commitmentsAddedInRun(commitments, undefined)).toEqual([]);
  });
});

describe("stableIdRange", () => {
  it("gives the first and last number", () => {
    expect(stableIdRange(["sb_C173", "sb_C116", "sb_C120"])).toBe("C116–C173");
    expect(stableIdRange(["sb_C007"])).toBe("C007");
    expect(stableIdRange([])).toBeNull();
  });
});

describe("addOnAdditions", () => {
  const steps = [
    // newest first, like the plan's pipelineSteps
    {
      step: "extractMeasures",
      status: "completed" as const,
      startedAt: "2026-12-10T12:08:00.000Z",
      completedAt: "2026-12-10T12:09:00.000Z",
    },
    { step: SUPPLEMENT_STEP, ...run },
    {
      step: "extractMeasures",
      status: "completed" as const,
      startedAt: "2026-12-02T10:00:00.000Z",
      completedAt: "2026-12-02T10:01:00.000Z",
    },
  ];
  const commitments = [
    { id: "old", createdAt: "2026-12-02T09:00:00.000Z" },
    { id: "added", createdAt: "2026-12-10T12:04:00.000Z" },
  ];
  const measures = [
    { id: "old-m", createdAt: "2026-12-02T10:00:30.000Z" },
    { id: "added-m", createdAt: "2026-12-10T12:08:30.000Z" },
  ];

  it("finds the commitments and measures the add-on run created", () => {
    const additions = addOnAdditions(steps, commitments, measures);
    expect([...additions!.commitmentIds]).toEqual(["added"]);
    expect([...additions!.measureIds]).toEqual(["added-m"]);
  });

  it("is null when no add-on additions survive", () => {
    expect(addOnAdditions(steps, [commitments[0]!], measures)).toBeNull();
    expect(addOnAdditions(steps.slice(2), commitments, measures)).toBeNull();
  });

  it("narrows the detail to the additions", () => {
    const additions = addOnAdditions(steps, commitments, measures)!;
    const detail = { id: "p", commitments, extractedMeasures: measures };
    const scoped = onlyAddOnAdditions(detail, additions);
    expect(scoped.id).toBe("p");
    expect(scoped.commitments.map((c) => c.id)).toEqual(["added"]);
    expect(scoped.extractedMeasures.map((m) => m.id)).toEqual(["added-m"]);
  });
});
