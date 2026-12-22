import { Callout } from "@/ui/callout";
import { ViewModePills } from "@/ui/view-mode-pills";
import { useExploreDataset } from "../hooks/useExploreDataset";
import type { ExploreViewId } from "../lib/explore-types";
import { MapKpiView } from "./MapKpiView";
import { GoalTrackingView } from "./GoalTrackingView";
import { ShiftsInterventionsView } from "./ShiftsInterventionsView";
import { TefFrameworkView } from "./TefFrameworkView";
import { PlanAnatomyView } from "./PlanAnatomyView";
import { WebsiteVisualsView } from "./WebsiteVisualsView";
import { WebsiteVisualsV2View } from "./WebsiteVisualsV2View";
import type { useClimatePlansExploreParams } from "../hooks/useClimatePlansExploreParams";

const VIEW_OPTIONS: { value: ExploreViewId; label: string }[] = [
  { value: "map", label: "KPI map" },
  { value: "goals", label: "Goal tracking" },
  { value: "shifts", label: "Shifts & interventions" },
  { value: "tef-framework", label: "TEF framework" },
  { value: "anatomy", label: "Plan anatomy" },
  { value: "website", label: "Not Used Website Ideas" },
  { value: "website-v2", label: "Website visuals v2" },
];

export function ExploreDataView({
  params,
}: {
  params: ReturnType<typeof useClimatePlansExploreParams>;
}) {
  const { data, isLoading, error } = useExploreDataset(true);

  if (isLoading && !data) {
    return (
      <div className="flex items-center justify-center py-24 text-gray-02">
        Loading pipeline extracts and emissions…
      </div>
    );
  }

  if (error && !data) {
    return (
      <Callout variant="error" title="Could not load explore data">
        <p className="text-sm text-pink-03/80 mt-1">{error}</p>
      </Callout>
    );
  }

  if (!data) return null;

  return (
    <div className="space-y-5">
      <p className="text-sm text-gray-02 max-w-3xl">
        Internal reading views over live climate-plans-pipeline runs. Grey map
        cells and empty tables are expected until more climate plans are run.
        Each view states the exact fields and formulas it uses so we can argue
        about the story, not the arithmetic.
      </p>
      <ViewModePills
        options={VIEW_OPTIONS}
        value={params.view}
        onValueChange={params.setView}
        ariaLabel="Explore views"
      />
      {params.view === "map" ? (
        <MapKpiView
          records={data.municipalities}
          geo={params.geo}
          onGeoChange={params.setGeo}
          kpi={params.kpi}
          onKpiChange={params.setKpi}
          tefGroup={params.tefGroup}
          onTefGroupChange={params.setTefGroup}
          selectedName={params.selectedName}
          onSelectName={params.setSelectedName}
          compareName={params.compareName}
          onCompareNameChange={params.setCompareName}
          tefImplied={params.tefImplied}
          onTefImpliedChange={params.setTefImplied}
          sectorEmissions={data.sectorEmissions}
        />
      ) : null}
      {params.view === "goals" ? (
        <GoalTrackingView
          dataset={data}
          selectedName={params.selectedName}
          onSelectName={params.setSelectedName}
          layout={params.goalsLayout}
          onLayoutChange={params.setGoalsLayout}
          groupBy={params.goalsGroupBy}
          onGroupByChange={params.setGoalsGroupBy}
          atlasScope={params.goalsAtlasScope}
          onAtlasScopeChange={params.setGoalsAtlasScope}
        />
      ) : null}
      {params.view === "shifts" ? (
        <ShiftsInterventionsView
          records={data.municipalities}
          layout={params.shiftsLayout}
          onLayoutChange={params.setShiftsLayout}
          selectedName={params.selectedName}
          onSelectName={params.setSelectedName}
          balanceScope={params.shiftsScope}
          onBalanceScopeChange={params.setShiftsScope}
        />
      ) : null}
      {params.view === "tef-framework" ? (
        <TefFrameworkView
          records={data.municipalities}
          sectorEmissions={data.sectorEmissions}
          scope={params.tefScope}
          onScopeChange={params.setTefScope}
          placeName={params.selectedName}
          onPlaceNameChange={params.setSelectedName}
          metric={params.tefMetric}
          onMetricChange={params.setTefMetric}
          showEmissions={params.tefEmissions}
          onShowEmissionsChange={params.setTefEmissions}
          layout={params.tefLayout}
          onLayoutChange={params.setTefLayout}
          heightMode={params.tefHeight}
          onHeightModeChange={params.setTefHeight}
          selectedTefId={params.selectedTefId}
          onSelectTefId={params.setSelectedTefId}
          tefImplied={params.tefImplied}
          onTefImpliedChange={params.setTefImplied}
          tefSource={params.tefSource}
          onTefSourceChange={params.setTefSource}
        />
      ) : null}
      {params.view === "anatomy" ? (
        <PlanAnatomyView records={data.municipalities} />
      ) : null}
      {params.view === "website" ? (
        <WebsiteVisualsView
          records={data.municipalities}
          sectorEmissions={data.sectorEmissions}
          selectedName={params.selectedName}
          onSelectName={params.setSelectedName}
        />
      ) : null}
      {params.view === "website-v2" ? (
        <WebsiteVisualsV2View
          records={data.municipalities}
          sectorEmissions={data.sectorEmissions}
          selectedName={params.selectedName}
          onSelectName={params.setSelectedName}
          demo={params.demo}
        />
      ) : null}
    </div>
  );
}
