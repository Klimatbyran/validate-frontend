// @ts-nocheck -- copied from Klimatbyran/frontend by scripts/sync-site-mirror.mjs
import type { ComparisonEntityVariant } from "@/site-mirror/vendor/utils/compare/comparisonUtils";

type ComparisonCopyBase =
  | "pickerTitle"
  | "pickerPlaceholder"
  | "pickerEmpty"
  | "pickerLoading"
  | "addEntity";

export function getComparisonCopyKey(
  base: ComparisonCopyBase,
  entityVariant?: ComparisonEntityVariant | null,
): string {
  if (entityVariant) {
    return `explorePage.comparison.${base}.${entityVariant}`;
  }
  return `explorePage.comparison.${base}.default`;
}
