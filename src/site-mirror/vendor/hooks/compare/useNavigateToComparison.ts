// @ts-nocheck -- copied from Klimatbyran/frontend by scripts/sync-site-mirror.mjs
import { useCallback } from "react";
import { useLocation, useNavigate } from "@/site-mirror/shims/react-router-dom";
import { useLanguage } from "@/site-mirror/shims/language-provider";
import { useComparison } from "@/site-mirror/vendor/contexts/ComparisonContext";
import { localizedPath } from "@/site-mirror/vendor/utils/routing";
import {
  buildComparisonReturnTo,
  COMPARISON_MIN,
  isCompareRoute,
  setComparisonReturnTo,
  setComparisonViewSnapshot,
} from "@/site-mirror/vendor/utils/compare/comparisonUtils";

export function useNavigateToComparison() {
  const navigate = useNavigate();
  const location = useLocation();
  const { currentLanguage } = useLanguage();
  const { selectedIds, variant, clearSelection } = useComparison();

  return useCallback(() => {
    if (variant && selectedIds.length >= COMPARISON_MIN) {
      setComparisonViewSnapshot({ selectedIds, variant });
    }

    if (!isCompareRoute(location.pathname)) {
      setComparisonReturnTo(buildComparisonReturnTo(location));
    }

    clearSelection();
    navigate(localizedPath(currentLanguage, "/explore/compare"));
  }, [
    clearSelection,
    currentLanguage,
    location.hash,
    location.pathname,
    location.search,
    navigate,
    selectedIds,
    variant,
  ]);
}
