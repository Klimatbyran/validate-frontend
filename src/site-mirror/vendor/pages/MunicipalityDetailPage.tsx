// @ts-nocheck -- copied from Klimatbyran/frontend by scripts/sync-site-mirror.mjs
import { useParams, useLocation } from "@/site-mirror/shims/react-router-dom";
import { useTranslation } from "react-i18next";
import { useMemo } from "react";
import type { TFunction } from "i18next";
import {
  useMunicipalityDetails,
  useMunicipalityDetailHeaderStats,
} from "@/site-mirror/vendor/hooks/municipalities/useMunicipalityDetails";
import { Municipality, transformEmissionsData } from "@/site-mirror/vendor/types/municipality";
import {
  formatEmissionsAbsolute,
  formatPercent,
  localizeUnit,
} from "@/site-mirror/vendor/utils/formatting/localization";
import { useLanguage } from "@/site-mirror/shims/language-provider";
import { useSectorEmissions } from "@/site-mirror/vendor/hooks/territories/useSectorEmissions";
import { TerritoryEmissions } from "@/site-mirror/vendor/components/territories/TerritoryEmissions";
import { useHiddenItems } from "@/site-mirror/vendor/components/charts";
import { PageLoading } from "@/site-mirror/vendor/components/pageStates/Loading";
import { PageError } from "@/site-mirror/vendor/components/pageStates/Error";
import { PageNoData } from "@/site-mirror/vendor/components/pageStates/NoData";
import { useSectorYearSelection } from "@/site-mirror/vendor/hooks/territories/useSectorYearSelection";
import { getProcurementRequirementsText } from "@/site-mirror/vendor/utils/municipality/procurement";
import { LinkCard } from "@/site-mirror/vendor/components/detail/DetailLinkCard";
import {
  climatePlanStatusLabel,
  climatePlanStatusTone,
} from "@/site-mirror/vendor/lib/climatePlanStatus";
import { DetailHeader } from "@/site-mirror/vendor/components/detail/DetailHeader";
import { ComparisonDetailChip } from "@/site-mirror/vendor/components/compare/ComparisonDetailChip";
import { buildComparisonLinkTo } from "@/site-mirror/vendor/utils/compare/comparisonUtils";
import { TerritorySupplementalData } from "@/site-mirror/vendor/components/detail/TerritorySupplementalData";
import { DetailSection } from "@/site-mirror/vendor/components/detail/DetailSection";
import { DetailWrapper } from "@/site-mirror/vendor/components/detail/DetailWrapper";
import { useSectors } from "@/site-mirror/vendor/hooks/territories/useSectors";
import { DetailLinkCardGrid } from "@/site-mirror/vendor/components/detail/DetailGrid";
import { SectorEmissionsChart } from "@/site-mirror/vendor/components/charts/sectorChart/SectorEmissions";
import type { SupportedLanguage } from "@/site-mirror/vendor/lib/languageDetection";
import type { DataGuideItemId } from "@/site-mirror/vendor/data-guide/items";
import { Seo } from "@/site-mirror/shims/seo";
import { generateMunicipalitySeoMeta } from "@/site-mirror/shims/entity-seo";
import { getSeoForRoute } from "@/site-mirror/shims/seo-routes";
import { getEntityDetailPath } from "@/site-mirror/vendor/utils/routing";
import { stagingFeatureFlagEnabled } from "@/site-mirror/shims/feature-flags";
import { planTargetMarkers } from "@/site-mirror/vendor/lib/climate-plan-website-kpis";
import { ClimatePlanWebsiteKpisSection } from "@/site-mirror/vendor/components/municipalities/climate-plan-website-kpis/ClimatePlanWebsiteKpisSection";

function MunicipalityLinkCards({
  municipality,
  requirementsInProcurement,
  t,
}: {
  municipality: Municipality;
  requirementsInProcurement: string;
  t: TFunction;
}) {
  const planTone = climatePlanStatusTone(
    municipality.climatePlanYear,
    municipality.climatePlanLink,
  );
  return (
    <DetailLinkCardGrid>
      <LinkCard
        title={t("municipalityDetailPage.climatePlan")}
        description={climatePlanStatusLabel({
          year: municipality.climatePlanYear,
          link: municipality.climatePlanLink,
          adopted: (year) => t("municipalityDetailPage.adopted", { year }),
          noYear: t("municipalityDetailPage.climatePlanNoYear"),
          missing: t("municipalityDetailPage.noClimatePlan"),
        })}
        link={
          municipality.climatePlanLink
            ? municipality.climatePlanLink
            : undefined
        }
        descriptionClassName={
          planTone === "adopted"
            ? "text-blue-3"
            : planTone === "noYear"
              ? "text-orange-2"
              : "text-pink-3"
        }
      />
      <LinkCard
        title={t("municipalityDetailPage.procurementRequirements")}
        description={requirementsInProcurement}
        link={municipality.procurementLink || undefined}
        descriptionClassName={
          municipality.procurementScore === 2
            ? "text-blue-3"
            : municipality.procurementScore === 1
              ? "text-orange-2"
              : "text-pink-3"
        }
      />
    </DetailLinkCardGrid>
  );
}

function getSustainableTransportItems(
  municipality: Municipality,
  currentLanguage: SupportedLanguage,
  t: TFunction,
) {
  const evcp = municipality.electricVehiclePerChargePoints;
  return [
    {
      title: t("municipalityDetailPage.electricCarChange"),
      value: `${formatPercent(
        municipality.electricCarChangePercent,
        currentLanguage,
        true,
      )}`,
      valueClassName: "text-orange-2",
    },
    {
      title: t("municipalityDetailPage.electricCarsPerChargePoint"),
      value: evcp
        ? localizeUnit(evcp, currentLanguage)
        : t("municipalityDetailPage.noChargePoints"),
      valueClassName: evcp && evcp > 10 ? "text-pink-3" : "text-blue-3",
    },
    {
      title: t("municipalityDetailPage.bicycleMetrePerCapita"),
      value: localizeUnit(municipality.bicycleMetrePerCapita, currentLanguage),
      valueClassName: "text-orange-2",
    },
  ];
}

function useMunicipalityPageData(id: string | undefined) {
  const { t } = useTranslation();
  const {
    municipality,
    loading: municipalityLoading,
    error,
  } = useMunicipalityDetails(id || "");
  const { currentLanguage } = useLanguage();

  const { sectorEmissions, loading: sectorEmissionsLoading } =
    useSectorEmissions("municipalities", id);

  const { getSectorInfo } = useSectors();
  const { hiddenItems: filteredSectors, setHiddenItems: setFilteredSectors } =
    useHiddenItems<string>([]);
  const lastYearEmissions = municipality?.emissions.at(-1);
  const lastYear = lastYearEmissions?.year;
  const lastYearEmissionsTon = lastYearEmissions
    ? formatEmissionsAbsolute(lastYearEmissions.value, currentLanguage)
    : t("noData");

  const headerStats = useMunicipalityDetailHeaderStats(
    municipality,
    lastYear,
    lastYearEmissionsTon,
  );

  const requirementsInProcurement = municipality
    ? getProcurementRequirementsText(municipality.procurementScore, t)
    : "";

  const emissionsData = municipality
    ? transformEmissionsData(municipality)
    : [];

  const { availableYears, currentYear } = useSectorYearSelection(
    sectorEmissions,
    lastYear,
  );

  return {
    t,
    municipality,
    loading: municipalityLoading || sectorEmissionsLoading,
    error,
    currentLanguage,
    sectorEmissions,
    getSectorInfo,
    filteredSectors,
    setFilteredSectors,
    lastYear,
    lastYearEmissionsTon,
    headerStats,
    requirementsInProcurement,
    emissionsData,
    availableYears,
    currentYear,
  };
}

const HEADER_HELP_ITEMS: DataGuideItemId[] = [
  "onTrackForParis",
  "municipalityTotalEmissions",
  "detailWhyDataDelay",
  "municipalityDeeperChanges",
  "municipalityConsumptionEmissionPerPerson",
  "municipalityLocalVsConsumption",
];

const SUSTAINABLE_TRANSPORT_HELP_ITEMS: DataGuideItemId[] = [
  "municipalityClimatePlans",
  "municipalityProcurement",
  "municipalityElectricCarShare",
  "municipalityChargingPoints",
  "municipalityBicyclePaths",
];

export function MunicipalityDetailPage() {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const {
    t,
    municipality,
    loading,
    error,
    currentLanguage,
    sectorEmissions,
    getSectorInfo,
    filteredSectors,
    setFilteredSectors,
    lastYear,
    lastYearEmissionsTon,
    headerStats,
    requirementsInProcurement,
    emissionsData,
    availableYears,
    currentYear,
  } = useMunicipalityPageData(id);

  // Generate data-driven SEO meta (memoized to prevent re-renders)
  const seoMeta = useMemo(() => {
    if (!municipality) {
      // Fallback to route-level SEO when data not available
      return getSeoForRoute(location.pathname, { id: id || "" });
    }

    return generateMunicipalitySeoMeta(municipality, location.pathname, {
      lastYear,
      lastYearEmissionsTon,
    });
  }, [municipality, location.pathname, lastYear, lastYearEmissionsTon, id]);

  if (error) return <PageError />;
  if (loading) return <PageLoading />;
  if (!municipality) return <PageNoData />;

  return (
    <>
      <Seo meta={seoMeta} />

      <DetailWrapper>
        <DetailHeader
          name={municipality.name}
          logoUrl={municipality.logoUrl}
          helpItems={HEADER_HELP_ITEMS}
          stats={headerStats}
          headerChip={
            <ComparisonDetailChip
              linkTo={buildComparisonLinkTo("municipality", municipality.name)}
              variant="municipality"
              name={municipality.name}
            />
          }
          supplementalData={
            <TerritorySupplementalData
              region={municipality.region}
              regionLinkTo={
                municipality.region
                  ? getEntityDetailPath("region", municipality.region)
                  : undefined
              }
              politicalRule={municipality.politicalRule}
              politicalKSO={municipality.politicalKSO}
            />
          }
        />

        <TerritoryEmissions
          emissionsData={emissionsData}
          sectorEmissions={sectorEmissions}
          planTargets={
            stagingFeatureFlagEnabled()
              ? planTargetMarkers(
                  municipality.climatePlanContent?.climateTargets,
                  emissionsData,
                )
              : null
          }
        />

        <SectorEmissionsChart
          sectorEmissions={sectorEmissions}
          availableYears={availableYears}
          currentYear={currentYear}
          getSectorInfo={getSectorInfo}
          filteredSectors={filteredSectors}
          onFilteredSectorsChange={setFilteredSectors}
          helpItems={["municipalityAndRegionEmissionSources"]}
        />

        <MunicipalityLinkCards
          municipality={municipality}
          requirementsInProcurement={requirementsInProcurement}
          t={t}
        />

        {stagingFeatureFlagEnabled() ? (
          <ClimatePlanWebsiteKpisSection
            content={municipality.climatePlanContent}
          />
        ) : null}

        <DetailSection
          title={t("municipalityDetailPage.sustainableTransport")}
          items={getSustainableTransportItems(municipality, currentLanguage, t)}
          helpItems={SUSTAINABLE_TRANSPORT_HELP_ITEMS}
        />
      </DetailWrapper>
    </>
  );
}
