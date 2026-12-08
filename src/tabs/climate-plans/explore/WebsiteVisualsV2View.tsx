import { useMemo, useState } from "react";
import { Callout } from "@/ui/callout";
import { ViewModePills } from "@/ui/view-mode-pills";
import { MethodologyPanel } from "./MethodologyPanel";
import {
  MunicipalityDetailV2,
  MunicipalityOverviewV2,
  type OverviewKpi,
} from "./website-visuals-v2-mocks";
import type {
  ExploreMunicipalityRecord,
  SectorYearEmissions,
} from "../lib/explore-types";
import { namesMatch } from "../lib/municipality-names";
import { buildWebsiteV2PlaceBundle } from "../lib/website-v2-kpis";
import { ACTION_CONCRETENESS_METHOD_VERSION } from "../lib/action-concreteness-score";
import {
  WEBSITE_V2_DEMO_EMISSIONS,
  WEBSITE_V2_DEMO_RECORDS,
} from "../lib/website-v2-demo-fixture";

type V2Surface = "muni-detail" | "muni-overview";

const SURFACE_OPTIONS: { value: V2Surface; label: string }[] = [
  { value: "muni-overview", label: "Municipality overview" },
  { value: "muni-detail", label: "Municipality detail" },
];

export function WebsiteVisualsV2View({
  records,
  sectorEmissions,
  selectedName,
  onSelectName,
  demo = false,
}: {
  records: ExploreMunicipalityRecord[];
  sectorEmissions: SectorYearEmissions[];
  selectedName: string | null;
  onSelectName: (name: string) => void;
  /** Local demo fixture when APIs are empty / unreachable (`?demo=1`). */
  demo?: boolean;
}) {
  const [surface, setSurface] = useState<V2Surface>("muni-overview");
  const [overviewKpi, setOverviewKpi] = useState<OverviewKpi>("concreteness");
  const [localName, setLocalName] = useState<string | null>(null);

  // Force with ?demo=1; in local Vite also fall back when the explore load is empty.
  const useDemo =
    demo || (Boolean(import.meta.env.DEV) && records.length === 0);
  const effectiveRecords = useDemo ? WEBSITE_V2_DEMO_RECORDS : records;
  const effectiveEmissions = useDemo
    ? WEBSITE_V2_DEMO_EMISSIONS
    : sectorEmissions;

  const places = useMemo(
    () =>
      [...effectiveRecords]
        .map((r) => r.name)
        .sort((a, b) => a.localeCompare(b, "sv")),
    [effectiveRecords],
  );

  const bundles = useMemo(
    () =>
      effectiveRecords.map((r) =>
        buildWebsiteV2PlaceBundle(r, effectiveEmissions),
      ),
    [effectiveRecords, effectiveEmissions],
  );

  const effectiveMuniName =
    places.find((p) => namesMatch(p, selectedName ?? "")) ??
    places.find((p) => namesMatch(p, localName ?? "")) ??
    places[0] ??
    null;

  const selectedBundle =
    bundles.find((b) => namesMatch(b.record.name, effectiveMuniName ?? "")) ??
    null;

  const coverage = useMemo(() => {
    const withMeasures = bundles.filter((b) => b.uniqueMeasureCount > 0).length;
    const withScore = bundles.filter(
      (b) => b.concreteness.score != null,
    ).length;
    const withCoverage = bundles.filter(
      (b) => b.coverage.coverage != null,
    ).length;
    const withTargets = bundles.filter((b) => b.climateTargets != null).length;
    return {
      total: bundles.length,
      withMeasures,
      withScore,
      withCoverage,
      withTargets,
    };
  }, [bundles]);

  return (
    <div className="space-y-5">
      <MethodologyPanel
        data="Website visuals v2 — municipality overview + detail, mirroring the Klimatkollen climate-plan section. Live explore extracts (plan actions, climate targets, clear vs broad framework matches, Unearth sector emissions). Old Website visuals tab kept for reference."
        calculation={`Public views (${ACTION_CONCRETENESS_METHOD_VERSION}): (1) targets — headline net-zero year and 2030 % cut (whole-area, non-historic; territorial preferred); (2) Climate Plan Clarity — actions grouped by from → to activity shift, best who/what/when/how score per shift, averaged; (3) emissions coverage — share of local emissions (six sectors, international transport / machinery / product use excluded) in sectors with ≥2 from → to shifts where at least one action names a concrete what; (4) Climate Plan Actions — unique action count.`}
        extra="Internal only: framework directness and the experimental combined trim sit beside the primary score for comparison. Skipped on purpose: climate-plans story, region detail, region overview."
      />

      <Callout variant="info" title="Website visuals v2">
        <p className="text-sm text-gray-02 mt-1">
          Matches the planned Klimatkollen layout: targets and action count up
          top, emissions coverage with an emissions-vs-actions chart, and
          clarity scored on the most specific action per activity shift. Action
          count is volume, not quality.
        </p>
      </Callout>

      {useDemo ? (
        <Callout variant="warning" title="Demo fixture active">
          <p className="text-sm text-orange-02/90 mt-1">
            Live explore load is empty or{" "}
            <code className="font-mono text-xs">demo=1</code> is set — showing
            three sample municipalities (Umeå, Skellefteå, Lycksele) so the
            layout can be reviewed. Remove{" "}
            <code className="font-mono text-xs">demo=1</code> once pipeline
            extracts load.
          </p>
        </Callout>
      ) : null}

      <div className="flex flex-wrap gap-3 items-center">
        <ViewModePills
          options={SURFACE_OPTIONS}
          value={surface}
          onValueChange={setSurface}
          ariaLabel="Website v2 surface"
          className="rounded-lg"
        />
        {surface === "muni-detail" ? (
          <select
            value={effectiveMuniName ?? ""}
            onChange={(e) => {
              setLocalName(e.target.value);
              onSelectName(e.target.value);
            }}
            className="text-sm bg-gray-04 border border-gray-03/50 text-gray-01 rounded px-3 py-2"
          >
            {places.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        ) : null}
        <span className="text-xs text-gray-02">
          {coverage.withScore}/{coverage.total} scored · {coverage.withCoverage}{" "}
          with emissions coverage · {coverage.withMeasures} with actions ·{" "}
          {coverage.withTargets} with targets checked
        </span>
      </div>

      {surface === "muni-overview" ? (
        <MunicipalityOverviewV2
          bundles={bundles}
          selectedName={effectiveMuniName}
          onSelectName={(name) => {
            setLocalName(name);
            onSelectName(name);
          }}
          activeKpi={overviewKpi}
          onKpiChange={setOverviewKpi}
        />
      ) : null}

      {surface === "muni-detail" && selectedBundle ? (
        <MunicipalityDetailV2 bundle={selectedBundle} />
      ) : null}
    </div>
  );
}
