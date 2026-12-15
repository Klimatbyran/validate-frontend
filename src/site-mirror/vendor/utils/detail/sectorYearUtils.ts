// @ts-nocheck -- copied from Klimatbyran/frontend by scripts/sync-site-mirror.mjs
import { SectorEmissionsResponse } from "@/site-mirror/vendor/types/emissions";

export function getAvailableYearsFromSectors(
  sectorEmissions:
    | SectorEmissionsResponse
    | { sectors?: Record<string, Record<string, number>> }
    | null,
): number[] {
  if (!sectorEmissions?.sectors) {
    return [];
  }

  return Object.keys(sectorEmissions.sectors)
    .map(Number)
    .filter(
      (year) =>
        !isNaN(year) &&
        Object.keys(sectorEmissions.sectors?.[year] || {}).length > 0,
    )
    .sort((a, b) => b - a);
}
