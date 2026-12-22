// @ts-nocheck -- copied from Klimatbyran/frontend by scripts/sync-site-mirror.mjs
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { cn } from "@/site-mirror/vendor/lib/utils";
import {
  formatPercentChange,
  localizeUnit,
} from "@/site-mirror/vendor/utils/formatting/localization";
import { useLanguage } from "@/site-mirror/shims/language-provider";
import { DetailStat } from "@/site-mirror/vendor/components/detail/DetailHeader";
import { createMeetsParisStat } from "@/site-mirror/vendor/components/detail/meetsParisStat";
import { getMunicipalityDetails } from "@/site-mirror/vendor/lib/api";
import { Municipality } from "@/site-mirror/vendor/types/municipality";

export function useMunicipalityDetails(id: string) {
  const {
    data: municipality,
    isLoading,
    error,
  } = useQuery({
    queryKey: ["municipality", id],
    queryFn: () => getMunicipalityDetails(id),
    enabled: !!id,
    staleTime: 1800000,
  });

  return {
    municipality: municipality
      ? ({
          ...municipality,
          meetsParisGoal:
            municipality.totalTrend <= municipality.totalCarbonLaw,
          climatePlan: Boolean(
            municipality.climatePlanLink &&
              municipality.climatePlanLink !== "Saknar plan",
          ),
        } as Municipality)
      : null,
    loading: isLoading,
    error,
  };
}

export function useMunicipalityDetailHeaderStats(
  municipality: Municipality | null,
  lastYear: number | undefined,
  lastYearEmissionsTon: string,
) {
  const { t } = useTranslation();
  const { currentLanguage } = useLanguage();

  const stats: DetailStat[] = municipality
    ? [
        createMeetsParisStat(municipality.meetsParisGoal, t),
        {
          label: t("municipalityDetailPage.annualChangeSince2015"),
          value: formatPercentChange(
            municipality.historicalEmissionChangePercent,
            currentLanguage,
          ),
          valueClassName: cn(
            municipality.historicalEmissionChangePercent > 0
              ? "text-pink-3"
              : "text-orange-2",
          ),
        },
        {
          label: t("detailPage.totalEmissions", {
            year: lastYear,
          }),
          value: lastYearEmissionsTon,
          unit: t("emissionsUnit"),
          valueClassName: "text-orange-2",
          info: true,
          infoText: t("municipalityDetailPage.totalEmissionsTooltip"),
        },
        {
          label: t("municipalityDetailPage.consumptionEmissionsPerCapita"),
          value: localizeUnit(
            municipality.totalConsumptionEmission,
            currentLanguage,
          ),
          valueClassName: "text-orange-2",
          unit: t("emissionsUnit"),
        },
      ]
    : [];

  return stats;
}
