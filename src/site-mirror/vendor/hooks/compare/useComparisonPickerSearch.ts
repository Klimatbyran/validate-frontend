// @ts-nocheck -- copied from Klimatbyran/frontend by scripts/sync-site-mirror.mjs
import { useMemo } from "react";
import { CombinedData, useCombinedData } from "@/site-mirror/vendor/hooks/useCombinedData";
import { useHeroGlobalSearch } from "@/site-mirror/vendor/hooks/landing/useHeroGlobalSearch";
import { useComparison } from "@/site-mirror/vendor/contexts/ComparisonContext";
import { COMPARISON_SEARCH_CATEGORIES } from "@/site-mirror/vendor/components/compare/comparisonPicker.constants";
import {
  combinedDataToComparison,
  isComparableSearchResult,
  variantToCategory,
  type ComparisonEntityCategory,
  type ComparisonEntityVariant,
} from "@/site-mirror/vendor/utils/compare/comparisonUtils";

export type ComparisonPickerSearchGroup = {
  category: ComparisonEntityCategory;
  items: CombinedData[];
};

export function useComparisonPickerSearch(
  inputValue: string,
  entityVariant?: ComparisonEntityVariant | null,
) {
  const { isSelected } = useComparison();
  const { searchResults, isSearching, isDebouncing } = useHeroGlobalSearch(
    inputValue,
    { skipDiversityCap: true },
  );
  const { data: combinedData, loading: combinedLoading } = useCombinedData(
    searchResults,
    inputValue,
  );

  const allowedCategory = entityVariant
    ? variantToCategory(entityVariant)
    : null;

  const comparableData = useMemo(() => {
    const comparable = combinedData.filter(isComparableSearchResult);
    const categoryFiltered = allowedCategory
      ? comparable.filter((item) => item.category === allowedCategory)
      : comparable;

    return categoryFiltered.filter((item) => {
      const mapped = combinedDataToComparison(item);
      return mapped ? !isSelected(mapped.linkTo) : true;
    });
  }, [allowedCategory, combinedData, isSelected]);

  const groupedLists = useMemo((): ComparisonPickerSearchGroup[] => {
    return COMPARISON_SEARCH_CATEGORIES.map((category) => ({
      category,
      items: comparableData.filter((item) => item.category === category),
    })).filter(
      (group) =>
        group.items.length > 0 &&
        (!allowedCategory || group.category === allowedCategory),
    );
  }, [allowedCategory, comparableData]);

  const hasSearchQuery = inputValue.trim().length > 0;
  const isSearchPending = isSearching || isDebouncing || combinedLoading;
  const hasResults = groupedLists.some((group) => group.items.length > 0);

  return {
    groupedLists,
    hasSearchQuery,
    isSearchPending,
    hasResults,
    comparableDataLength: comparableData.length,
  };
}
