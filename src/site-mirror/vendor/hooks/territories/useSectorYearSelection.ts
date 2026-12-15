// @ts-nocheck -- copied from Klimatbyran/frontend by scripts/sync-site-mirror.mjs
import { useMemo } from "react";
import { getAvailableYearsFromSectors } from "@/site-mirror/vendor/utils/detail/sectorYearUtils";
import type { SectorEmissionsResponse } from "@/site-mirror/vendor/types/emissions";

type SectorEmissionsInput =
  | SectorEmissionsResponse
  | { sectors?: Record<string, Record<string, number>> }
  | null;

export function useSectorYearSelection(
  sectorEmissions: SectorEmissionsInput,
  defaultYear?: number,
) {
  const availableYears = useMemo(
    () => getAvailableYearsFromSectors(sectorEmissions),
    [sectorEmissions],
  );

  const currentYear = availableYears[0] ?? defaultYear ?? 2023;

  return { availableYears, currentYear };
}
