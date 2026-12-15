// @ts-nocheck -- copied from Klimatbyran/frontend by scripts/sync-site-mirror.mjs
import { useTranslation } from "react-i18next";
import { CombinedData } from "@/site-mirror/vendor/hooks/useCombinedData";
import { CommandItem } from "@/site-mirror/vendor/components/ui/command";
import type { ComparisonPickerSearchGroup } from "@/site-mirror/vendor/hooks/compare/useComparisonPickerSearch";
import { combinedDataToComparison } from "@/site-mirror/vendor/utils/compare/comparisonUtils";
import { ComparisonPickerRow } from "./ComparisonPickerRow";

interface ComparisonPickerSearchResultsProps {
  groupedLists: ComparisonPickerSearchGroup[];
  showRowTypeLabels: boolean;
  isSearchPending: boolean;
  isSelected: (linkTo: string) => boolean;
  isSelectionDisabled: (linkTo: string) => boolean;
  onSelect: (item: CombinedData) => void;
}

export function ComparisonPickerSearchResults({
  groupedLists,
  showRowTypeLabels,
  isSearchPending,
  isSelected,
  isSelectionDisabled,
  onSelect,
}: ComparisonPickerSearchResultsProps) {
  const { t } = useTranslation();

  if (isSearchPending) {
    return null;
  }

  return (
    <>
      {groupedLists.map(({ category, items }) =>
        items.map((item) => {
          const mapped = combinedDataToComparison(item);
          const selected = mapped ? isSelected(mapped.linkTo) : false;
          const disabled =
            mapped !== null && !selected && isSelectionDisabled(mapped.linkTo);

          return (
            <CommandItem
              key={`${category}-${item.id}`}
              value={`${item.name}-${item.id}`}
              disabled={disabled}
              onSelect={() => onSelect(item)}
              className="px-4 py-2.5"
            >
              <ComparisonPickerRow
                name={item.name}
                selected={selected}
                typeLabel={
                  showRowTypeLabels
                    ? t(
                        item.category === "companies"
                          ? "globalSearch.searchCategoryCompany"
                          : item.category === "municipalities"
                            ? "globalSearch.searchCategoryMunicipality"
                            : "globalSearch.searchCategoryRegion",
                      )
                    : undefined
                }
              />
            </CommandItem>
          );
        }),
      )}
    </>
  );
}
