// @ts-nocheck -- copied from Klimatbyran/frontend by scripts/sync-site-mirror.mjs
import React from "react";
import { Text } from "@/site-mirror/vendor/components/ui/text";
import { InfoTooltip } from "@/site-mirror/vendor/components/layout/InfoTooltip";
import useContainerQuery from "@/site-mirror/vendor/hooks/useContainerQuery";
import {
  DataViewSelector,
  ViewOption,
} from "@/site-mirror/vendor/components/charts/DataViewSelector";

// Generic card header props
interface CardHeaderProps<T extends string = string> {
  // Required fields
  title: string;

  // Optional fields with defaults
  tooltipContent?: string;
  unit?: string;
  description?: string;

  // Data view selector options (for charts)
  dataView?: T;
  setDataView?: (value: T) => void;
  dataViewOptions?: ViewOption<T>[];
  dataViewPlaceholder?: string;

  // Custom data view selector (if provided, overrides default behavior)
  customDataViewSelector?: React.ReactNode;

  // Layout options
  layout?: "wide" | "narrow";
  className?: string;
}

/**
 * Unified card header component that can be used for charts, data displays, and other card-like components.
 * All fields except title are optional to accommodate different use cases.
 */
export const CardHeader = <T extends string = string>({
  title,
  tooltipContent,
  unit,
  description,
  dataView,
  setDataView,
  dataViewOptions,
  dataViewPlaceholder,
  customDataViewSelector,
  layout = "wide",
  className = "",
}: CardHeaderProps<T>): React.ReactElement => {
  const [containerRef, isWide] = useContainerQuery<HTMLDivElement>(
    ({ width }) => {
      return width >= 512;
    },
  );

  // Determine if we should show the data view selector
  const showDataViewSelector =
    (dataView &&
      setDataView &&
      dataViewOptions &&
      dataViewOptions.length > 0) ||
    customDataViewSelector;
  const effectiveLayout =
    layout === "narrow" ? "narrow" : isWide ? "wide" : "narrow";

  return (
    <div className={`@container ${className}`} ref={containerRef}>
      <div className="flex flex-col @lg:flex-row @lg:items-center @lg:justify-between mb-6 @lg:mb-12 gap-4 @lg:gap-0">
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <Text variant="h3">{title}</Text>
            {tooltipContent && (
              <InfoTooltip ariaLabel="Information about this data">
                <p>{tooltipContent}</p>
              </InfoTooltip>
            )}
          </div>
          {unit && (
            <Text variant="body" className="text-grey">
              {unit}
            </Text>
          )}
          {description && (
            <Text variant="body" className="text-grey">
              {description}
            </Text>
          )}
        </div>

        {/* Data view selector - either custom or default */}
        {showDataViewSelector && (
          <div>
            {customDataViewSelector || (
              <DataViewSelector
                dataView={dataView!}
                setDataView={setDataView!}
                availableViews={dataViewOptions!}
                placeholder={dataViewPlaceholder}
                layout={effectiveLayout}
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default CardHeader;
