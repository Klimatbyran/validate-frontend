import { describe, expect, it } from "vitest";
import {
  emissionsVsActionsRows,
  type EmissionsCoverageRow,
} from "./website-v2-kpis";

const row = (
  sectorId: EmissionsCoverageRow["sectorId"],
  emissionShare: number,
  measureCount: number,
  specificShiftCount = 0,
): EmissionsCoverageRow => ({
  sectorId,
  label: sectorId,
  emissionShare,
  emissionTonnes: emissionShare * 1000,
  measureCount,
  addressed: measureCount > 0,
  specificShiftCount,
  covered: specificShiftCount >= 2,
});

describe("emissionsVsActionsRows", () => {
  it("orders by emissions, adds action share, keeps coverage", () => {
    const rows = emissionsVsActionsRows([
      row("energy", 0.1, 1),
      row("transport", 0.6, 3, 2),
      row("industry", 0.3, 0),
      row("waste", 0, 0),
    ]);
    expect(rows.map((r) => r.sectorId)).toEqual([
      "transport",
      "industry",
      "energy",
    ]);
    expect(rows[0]).toMatchObject({ actionShare: 0.75, covered: true });
    expect(rows[1]).toMatchObject({ actionShare: 0, covered: false });
    expect(rows[2]?.actionShare).toBe(0.25);
  });

  it("returns no rows without emissions data", () => {
    expect(
      emissionsVsActionsRows([row("transport", 0, 3), row("energy", 0, 1)]),
    ).toEqual([]);
  });
});
