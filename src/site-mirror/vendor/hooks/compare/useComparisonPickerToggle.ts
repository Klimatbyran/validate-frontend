// @ts-nocheck -- copied from Klimatbyran/frontend by scripts/sync-site-mirror.mjs
import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { useComparison } from "@/site-mirror/vendor/contexts/ComparisonContext";
import { useToast } from "@/site-mirror/vendor/contexts/ToastContext";
import type { ComparisonEntityVariant } from "@/site-mirror/vendor/utils/compare/comparisonUtils";
import { getTryToggleComparisonFailure } from "@/site-mirror/vendor/utils/compare/comparisonSelection";

export function useComparisonPickerToggle() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const {
    selectedIds,
    variant,
    toggleSelection,
    isSelected,
    isSelectionDisabled,
  } = useComparison();

  const showVariantMismatchToast = useCallback(() => {
    showToast(
      t("explorePage.comparison.variantMismatchTitle"),
      t("explorePage.comparison.variantMismatchMessage"),
    );
  }, [showToast, t]);

  const tryToggleSelection = useCallback(
    (linkTo: string, itemVariant: ComparisonEntityVariant): boolean => {
      const failure = getTryToggleComparisonFailure(
        { selectedIds, variant },
        linkTo,
        itemVariant,
      );

      if (failure === "variant_mismatch") {
        showVariantMismatchToast();
        return false;
      }

      if (failure === "max_reached") {
        return false;
      }

      toggleSelection(linkTo, itemVariant);
      return true;
    },
    [selectedIds, showVariantMismatchToast, toggleSelection, variant],
  );

  return {
    isSelected,
    isSelectionDisabled,
    tryToggleSelection,
  };
}
