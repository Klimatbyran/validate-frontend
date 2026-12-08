import { describe, expect, it } from "vitest";
import type { SectorFocusRow } from "./website-kpis";
import { emissionsVsActionsRows } from "./website-v2-kpis";

const row = (
  sectorId: SectorFocusRow["sectorId"],
  emissionShare: number,
  measureCount: number,
): SectorFocusRow => ({
  sectorId,
  label: sectorId,
  emissionShare,
  emissionTonnes: emissionShare * 1000,
  measureCount,
  addressed: measureCount > 0,
});

describe("emissionsVsActionsRows", () => {
  it("orders by emissions, adds action share, flags the largest source", () => {
    const rows = emissionsVsActionsRows([
      row("energy", 0.1, 1),
      row("transport", 0.6, 3),
      row("industry", 0.3, 0),
      row("waste", 0, 0),
    ]);
    expect(rows.map((r) => r.sectorId)).toEqual([
      "transport",
      "industry",
      "energy",
    ]);
    expect(rows[0]).toMatchObject({ actionShare: 0.75, isLargestSource: true });
    expect(rows[1]).toMatchObject({ actionShare: 0, isLargestSource: false });
    expect(rows[2]?.actionShare).toBe(0.25);
  });

  it("returns no rows without emissions data", () => {
    expect(
      emissionsVsActionsRows([row("transport", 0, 3), row("energy", 0, 1)]),
    ).toEqual([]);
  });

  it("flags every sector tied for the largest share", () => {
    const rows = emissionsVsActionsRows([
      row("transport", 0.4, 1),
      row("energy", 0.4, 0),
      row("waste", 0.2, 1),
    ]);
    expect(
      rows.filter((r) => r.isLargestSource).map((r) => r.sectorId),
    ).toEqual(["transport", "energy"]);
  });
});
