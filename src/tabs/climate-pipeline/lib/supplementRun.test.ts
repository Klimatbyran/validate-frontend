import { describe, expect, it } from "vitest";
import { commitmentsAddedInRun, stableIdRange } from "./supplementRun";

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
