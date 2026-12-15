// @ts-nocheck -- copied from Klimatbyran/frontend by scripts/sync-site-mirror.mjs
import { FC } from "react";
import { useTranslation } from "react-i18next";
import { DataPoint, SectorEmissions } from "@/site-mirror/vendor/types/emissions";
import {
  getDynamicChartHeight,
  useDataView,
  useHiddenItems,
  useMunicipalityViewOptions,
} from "@/site-mirror/vendor/components/charts";
import { CardHeader } from "@/site-mirror/vendor/components/layout/CardHeader";
import { SectionWithHelp } from "@/site-mirror/vendor/data-guide/SectionWithHelp";
import { TerritoryEmissionsGraph } from "./emissionsGraph/TerritoryEmissionsGraph";
import type { PlanTargetMarkers } from "@/site-mirror/vendor/lib/climate-plan-website-kpis";

type DataView = "overview" | "sectors";

interface TerritoryEmissionsProps {
  emissionsData: DataPoint[];
  sectorEmissions: SectorEmissions | null;
  className?: string;
  /** Climate plan targets to mark on the overview chart (municipalities). */
  planTargets?: PlanTargetMarkers | null;
}

export const TerritoryEmissions: FC<TerritoryEmissionsProps> = ({
  emissionsData,
  sectorEmissions,
  planTargets,
}) => {
  const { t } = useTranslation();

  const { dataView, setDataView } = useDataView<DataView>("overview", [
    "overview",
    "sectors",
  ]);
  const { hiddenItems: hiddenSectors, setHiddenItems: setHiddenSectors } =
    useHiddenItems<string>([]);

  const hasSectorData =
    !!sectorEmissions?.sectors &&
    Object.keys(sectorEmissions.sectors).length > 0;

  const dataViewOptions = useMunicipalityViewOptions(hasSectorData);

  return (
    <SectionWithHelp
      helpItems={[
        "parisAgreementLine",
        "municipalityImportanceOfEmissionSources",
      ]}
    >
      <CardHeader
        title={t("detailPage.emissionsDevelopment")}
        unit={t("detailPage.inTons")}
        dataView={dataView}
        setDataView={(value) => setDataView(value as "overview" | "sectors")}
        dataViewOptions={dataViewOptions}
        dataViewPlaceholder={t("municipalities.graph.selectView")}
      />
      <div
        className="mt-8"
        style={
          dataView === "overview"
            ? undefined
            : { height: getDynamicChartHeight(dataView, false) }
        }
      >
        <TerritoryEmissionsGraph
          projectedData={emissionsData}
          sectorEmissions={sectorEmissions || undefined}
          dataView={dataView}
          hiddenSectors={hiddenSectors}
          setHiddenSectors={setHiddenSectors}
          planTargets={planTargets}
        />
      </div>
    </SectionWithHelp>
  );
};
