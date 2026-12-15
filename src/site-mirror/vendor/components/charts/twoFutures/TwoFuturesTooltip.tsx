// @ts-nocheck -- copied from Klimatbyran/frontend by scripts/sync-site-mirror.mjs
import { useLanguage } from "@/site-mirror/shims/language-provider";
import { ChartTooltipContainer } from "@/site-mirror/vendor/components/charts/ChartTooltipContainer";
import { formatEmissionsAbsolute } from "@/site-mirror/vendor/utils/formatting/localization";
import type { TwoFuturesRow } from "@/site-mirror/vendor/components/territories/emissionsGraph/twoFuturesChartData";
import { ChartTooltipList } from "../ChartTooltipList";

export const FUTURE_LINE_DASH = "4 4";

type TooltipRow = {
  dataKey?: string;
  value?: number;
  name?: string;
  color?: string;
  payload?: TwoFuturesRow;
};

export type TwoFuturesTooltipLabels = Record<
  "history" | "historyEstimated" | "trend" | "paris",
  string
>;

function isAnchorEstimate(entry: TooltipRow, payload: TooltipRow[]) {
  if (entry.dataKey !== "historyEstimated") return false;
  return payload.some(
    (other) => other.dataKey === "history" && other.value != null,
  );
}

function shouldShowFutureEntry(entry: TooltipRow, payload: TooltipRow[]) {
  if (entry.dataKey === "history" || entry.dataKey === "historyEstimated")
    return true;

  return !payload.some(
    (other) =>
      (other.dataKey === "history" || other.dataKey === "historyEstimated") &&
      other.value != null,
  );
}

export function TwoFuturesTooltip({
  active,
  payload,
  label,
  labels,
}: {
  active?: boolean;
  payload?: TooltipRow[];
  label?: string | number;
  labels: TwoFuturesTooltipLabels;
}) {
  const { currentLanguage } = useLanguage();
  if (!active || !payload?.length) return null;

  const entries = payload
    .filter(
      (entry) =>
        entry.value != null &&
        entry.dataKey !== "parisBase" &&
        entry.dataKey !== "gap" &&
        !isAnchorEstimate(entry, payload) &&
        shouldShowFutureEntry(entry, payload),
    )
    .map((entry) => ({
      ...entry,
      name:
        labels[entry.dataKey as keyof TwoFuturesTooltipLabels] ?? entry.name,
      isAIGenerated:
        entry.dataKey === "history" && entry.payload?.historyIsAIGenerated,
      isSwatchSolid: entry.dataKey === "history",
    }));

  return (
    <ChartTooltipContainer>
      <ChartTooltipList
        label={String(label)}
        entries={entries}
        showAIIndicators={true}
        showSwatch={true}
        formatValue={(entry) =>
          formatEmissionsAbsolute(entry.value!, currentLanguage)
        }
      />
    </ChartTooltipContainer>
  );
}
