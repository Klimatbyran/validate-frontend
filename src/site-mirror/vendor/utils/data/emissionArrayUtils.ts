// @ts-nocheck -- copied from Klimatbyran/frontend by scripts/sync-site-mirror.mjs
import type { EmissionDataPoint } from "@/site-mirror/vendor/types/municipality";

export function mapEmissionArray(
  points:
    | ({
        year: string | number;
        value: number;
        isAIGenerated?: boolean;
      } | null)[]
    | null
    | undefined,
): (EmissionDataPoint | null)[] {
  return (points ?? []).map((p) =>
    p
      ? {
          year: Number(p.year),
          value: p.value,
          ...(p.isAIGenerated ? { isAIGenerated: true } : {}),
        }
      : null,
  );
}
