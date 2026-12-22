import { useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import { ViewModePills } from "@/ui/view-mode-pills";
import { MethodologyPanel } from "./MethodologyPanel";
import { TefDetailPanel } from "./TefDetailPanel";
import { TefFramework3dView } from "./TefFramework3dView";
import { TefImpliedFilterControl } from "./TefImpliedFilterControl";
import type {
  ExploreMunicipalityRecord,
  SectorYearEmissions,
  TefFrameworkHeightMode,
  TefFrameworkLayout,
} from "../lib/explore-types";
import {
  buildTefFrameworkCells,
  cellMetricValue,
  collectHitsWithPlace,
  filterHitsByScope,
  groupCellsBySector,
  listScopePlaces,
  packIntoColumns,
  tefCellFill,
  type TefFrameworkMetric,
  type TefFrameworkScope,
  type TefSectorId,
} from "../lib/tef-framework";
import {
  sectorEmissionSharesForScope,
  sectorGateMatchRates,
  type SectorEmissionShare,
  type SectorGateMatchRate,
} from "../lib/tef-sector-signals";
import {
  countImpliedFilterBucketsByMeasure,
  filterTefHits,
  hasExplicitJudgment,
  type TefImpliedFilter,
} from "../lib/tef-detail-summary";
import {
  TEF_SOURCE_DESCRIPTION,
  TEF_SOURCE_FILTER_OPTIONS,
  TEF_SOURCE_LABEL,
  filterHitsBySource,
  type TefSourceFilter,
} from "../lib/tef-hit-source";

const COLUMN_COUNTS: Record<string, number> = {
  transport: 3,
  industry: 4,
  afolu: 2,
  buildings: 3,
  energy: 3,
  waste: 2,
  other: 2,
};

export function TefFrameworkView({
  records,
  sectorEmissions,
  scope,
  onScopeChange,
  placeName,
  onPlaceNameChange,
  metric,
  onMetricChange,
  showEmissions,
  onShowEmissionsChange,
  layout,
  onLayoutChange,
  heightMode,
  onHeightModeChange,
  selectedTefId,
  onSelectTefId,
  tefImplied,
  onTefImpliedChange,
  tefSource,
  onTefSourceChange,
}: {
  records: ExploreMunicipalityRecord[];
  sectorEmissions: SectorYearEmissions[];
  scope: TefFrameworkScope;
  onScopeChange: (scope: TefFrameworkScope) => void;
  placeName: string | null;
  onPlaceNameChange: (name: string) => void;
  metric: TefFrameworkMetric;
  onMetricChange: (metric: TefFrameworkMetric) => void;
  showEmissions: boolean;
  onShowEmissionsChange: (value: boolean) => void;
  layout: TefFrameworkLayout;
  onLayoutChange: (layout: TefFrameworkLayout) => void;
  heightMode: TefFrameworkHeightMode;
  onHeightModeChange: (mode: TefFrameworkHeightMode) => void;
  selectedTefId: string | null;
  onSelectTefId: (id: string) => void;
  tefImplied: TefImpliedFilter;
  onTefImpliedChange: (value: TefImpliedFilter) => void;
  tefSource: TefSourceFilter;
  onTefSourceChange: (value: TefSourceFilter) => void;
}) {
  const [selectedSectorId, setSelectedSectorId] = useState<
    TefSectorId | "other" | null
  >(null);
  const places = useMemo(
    () => listScopePlaces(records, scope),
    [records, scope],
  );
  const effectivePlace =
    scope === "all"
      ? null
      : (places.find((p) => p === placeName) ?? places[0] ?? null);

  const allHits = useMemo(() => collectHitsWithPlace(records), [records]);
  const showImpliedFilter = hasExplicitJudgment(allHits);
  const impliedCounts = useMemo(
    () => countImpliedFilterBucketsByMeasure(allHits),
    [allHits],
  );

  const sourceCounts = useMemo(() => {
    const counts = { official: 0, proposed: 0, "runtime-shadow": 0 };
    const seen = {
      official: new Set<string>(),
      proposed: new Set<string>(),
      "runtime-shadow": new Set<string>(),
    };
    for (const hit of allHits) {
      const source = hit.source ?? "official";
      const key = `${hit.municipalityId}::${(hit.measureText ?? "").trim()}`;
      if (seen[source].has(key)) continue;
      seen[source].add(key);
      counts[source] += 1;
    }
    return counts;
  }, [allHits]);

  const cells = useMemo(() => {
    const scoped = filterHitsByScope(allHits, scope, effectivePlace);
    const bySource = filterHitsBySource(scoped, tefSource);
    const filtered = filterTefHits(bySource, tefImplied);
    return buildTefFrameworkCells(filtered);
  }, [allHits, scope, effectivePlace, tefImplied, tefSource]);

  const columns = useMemo(() => groupCellsBySector(cells), [cells]);

  const maxMetric = useMemo(() => {
    const values = cells.map((c) => cellMetricValue(c, metric));
    return Math.max(...values, metric === "strength" ? 1 : 1);
  }, [cells, metric]);

  const gateRates = useMemo(
    () => sectorGateMatchRates(records, scope, effectivePlace),
    [records, scope, effectivePlace],
  );

  const emissionShares = useMemo(
    () =>
      sectorEmissionSharesForScope(
        records,
        sectorEmissions,
        scope,
        effectivePlace,
      ),
    [records, sectorEmissions, scope, effectivePlace],
  );

  const selected = cells.find((c) => c.stableId === selectedTefId) ?? null;

  return (
    <div className="space-y-4">
      <MethodologyPanel
        data="Pipeline path: measure (plan statement) → activity_shifts[] (from/to/need) → transition_element_matches[] (TEF stable_id, confidence, optional explicit) including catalogue proposed STE-* shadows; runtime ShadowTransitionElement gaps attach after weak-match review. Gate domain from activity_shifts.transition_element_gate_domain. Sector emissions from Unearth / SMHI territorial series. Sector columns follow T-1 Transport … T-6 Waste. Extended and shadow TEFs without a catalogue sector are placed by the most common gate domain of the activity shifts that matched them; only those with no gate domain at all land in Other."
        calculation="Each cell is one TEF (stable_id) or runtime-shadow:<id>. Count = unique measures in scope that match this TEF (municipality + measure text) — not one row per activity shift. A measure with walking + cycling shifts that both match still counts once; the detail panel lists those activity shifts under the measure. Strength = Σ best confidence weight per measure (high=3, mid=2, low=1) / (3 × measures); runtime shadows default to mid. Places = distinct municipalities with ≥1 matching measure. Colour intensity scales the selected metric to the max cell in scope. Match rate on a header = gated shifts with ≥1 confirmed match in the same top domain / shifts gated to that domain. Optional emission bars = sector tonnes / sum of mapped buckets using each place’s latest year; machinery/product/other are excluded. 3D layout: SVG isometric pillars (height = emission share or relative tonnes); TEF cubes under each sector."
        extra="Source filter: Official TEFs (official Transition Elements catalogue, T-…-TE-…) · Extended TEFs (our STE-… additions to the catalogue, matched like official TEFs) · Shadow TEFs (runtime gaps from the weak-match review, before promotion). Scope mirrors the KPI map. When tePicker recorded explicit vs implied judgments, use All / Implied / Exclude implied; older runs may lack that field."
      />

      <div className="flex flex-wrap gap-2 items-center">
        <ViewModePills
          options={[
            { value: "3d", label: "3D emissions" },
            { value: "grid", label: "Catalogue" },
          ]}
          value={layout}
          onValueChange={onLayoutChange}
          ariaLabel="TEF framework layout"
          className="rounded-lg"
        />

        <div className="flex rounded-lg overflow-hidden border border-gray-03/40 text-sm">
          {(
            [
              ["all", "All"],
              ["region", "Region"],
              ["municipality", "Municipality"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => onScopeChange(value)}
              className={cn(
                "px-3 py-2",
                scope === value
                  ? "bg-gray-03/50 text-gray-01"
                  : "text-gray-02 hover:text-gray-01",
              )}
            >
              {label}
            </button>
          ))}
        </div>

        {scope !== "all" ? (
          <select
            value={effectivePlace ?? ""}
            onChange={(e) => onPlaceNameChange(e.target.value)}
            className="text-sm bg-gray-04 border border-gray-03/50 text-gray-01 rounded px-3 py-2"
          >
            {places.length === 0 ? (
              <option value="">No places with TEF matches</option>
            ) : (
              places.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))
            )}
          </select>
        ) : null}

        <select
          value={metric}
          onChange={(e) => onMetricChange(e.target.value as TefFrameworkMetric)}
          className="text-sm bg-gray-04 border border-gray-03/50 text-gray-01 rounded px-3 py-2"
        >
          <option value="hits">Colour by measure count</option>
          <option value="strength">Colour by match strength</option>
          <option value="municipalities">Colour by municipality count</option>
        </select>

        {layout === "3d" ? (
          <select
            value={heightMode}
            onChange={(e) =>
              onHeightModeChange(e.target.value as TefFrameworkHeightMode)
            }
            className="text-sm bg-gray-04 border border-gray-03/50 text-gray-01 rounded px-3 py-2"
          >
            <option value="share">Height by emission %</option>
            <option value="tonnes">Height by tonnes</option>
          </select>
        ) : (
          <label className="inline-flex items-center gap-2 text-sm text-gray-01 cursor-pointer select-none px-2 py-1.5 rounded-md border border-gray-03/40 bg-gray-04/40">
            <input
              type="checkbox"
              checked={showEmissions}
              onChange={(e) => onShowEmissionsChange(e.target.checked)}
              className="rounded border-gray-03"
            />
            Show emissions on headers
          </label>
        )}

        <select
          value={tefSource}
          onChange={(e) => onTefSourceChange(e.target.value as TefSourceFilter)}
          className="text-sm bg-gray-04 border border-gray-03/50 text-gray-01 rounded px-3 py-2"
          aria-label="TEF source filter"
        >
          {TEF_SOURCE_FILTER_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
              {option.value === "official"
                ? ` (${sourceCounts.official})`
                : option.value === "proposed"
                  ? ` (${sourceCounts.proposed})`
                  : option.value === "runtime-shadow"
                    ? ` (${sourceCounts["runtime-shadow"]})`
                    : ` (${allHits.length})`}
            </option>
          ))}
        </select>

        {showImpliedFilter ? (
          <TefImpliedFilterControl
            value={tefImplied}
            onChange={onTefImpliedChange}
            counts={impliedCounts}
          />
        ) : null}

        <span className="text-sm text-gray-02">
          {cells.length} TEFs · {cells.reduce((s, c) => s + c.hitCount, 0)}{" "}
          measures
          {scope !== "all" && effectivePlace ? ` · ${effectivePlace}` : ""}
        </span>
      </div>

      <TefSourceLegend />

      {cells.length === 0 && !gateRates.hasAnyGateData ? (
        <p className="text-sm text-gray-02 rounded-lg border border-gray-03/30 bg-gray-04/40 p-4">
          No TEF matches in this scope yet. Run more plans through{" "}
          <code className="font-mono text-xs">matchTransitionElements</code> or
          widen the scope.
        </p>
      ) : layout === "3d" ? (
        <TefFramework3dView
          columns={columns}
          emissionShares={emissionShares}
          gateRates={gateRates}
          heightMode={heightMode}
          metric={metric}
          maxMetric={maxMetric}
          selectedTefId={selectedTefId}
          onSelectTefId={onSelectTefId}
          selectedSectorId={selectedSectorId}
          onSelectSectorId={setSelectedSectorId}
        />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-gray-03/30 bg-gray-05/30 p-4">
          <div className="flex gap-3 min-w-max items-start">
            {columns.map((column) => {
              const packed = packIntoColumns(
                column.cells,
                COLUMN_COUNTS[column.sectorId] ?? 2,
              );
              const sectorId =
                column.sectorId === "other"
                  ? null
                  : (column.sectorId as TefSectorId);
              const gate = sectorId ? gateRates.bySector[sectorId] : null;
              const emissions = sectorId
                ? emissionShares.bySector[sectorId]
                : null;
              return (
                <section key={column.sectorId} className="shrink-0">
                  <SectorHeader
                    label={column.label}
                    code={column.code}
                    cellCount={column.cells.length}
                    rgb={column.rgb}
                    gate={
                      gateRates.hasAnyGateData &&
                      gate &&
                      sectorId &&
                      gate.gated > 0
                        ? gate
                        : null
                    }
                    emissions={
                      showEmissions && emissions && sectorId ? emissions : null
                    }
                    showEmissions={showEmissions}
                  />
                  {column.cells.length === 0 ? (
                    <div className="w-28 h-16 rounded-md border border-dashed border-gray-03/40 flex items-center justify-center text-[10px] text-gray-02/70">
                      no matches
                    </div>
                  ) : (
                    <div className="flex gap-1">
                      {packed.map((col, colIdx) => (
                        <div key={colIdx} className="flex flex-col gap-1">
                          {col.map((cell) => {
                            const value = cellMetricValue(cell, metric);
                            const intensity =
                              maxMetric <= 0 ? 0 : value / maxMetric;
                            const isSelected = selectedTefId === cell.stableId;
                            return (
                              <button
                                key={cell.stableId}
                                type="button"
                                title={`${cell.index ?? cell.stableId}: ${cell.title} (${TEF_SOURCE_LABEL[cell.source]}${cell.sectorFromGateDomain ? ", sector from gate domain" : ""})`}
                                onClick={() => onSelectTefId(cell.stableId)}
                                className={cn(
                                  "w-14 h-14 rounded-md border text-left p-1 flex flex-col justify-between transition-transform hover:scale-[1.03] relative",
                                  isSelected
                                    ? "border-gray-01 ring-2 ring-gray-01/40"
                                    : cell.source === "proposed"
                                      ? "border-dashed border-orange-03/70"
                                      : cell.source === "runtime-shadow"
                                        ? "border-dashed border-pink-03/70"
                                        : "border-black/20",
                                )}
                                style={{
                                  backgroundColor: tefCellFill(
                                    column.rgb,
                                    intensity,
                                  ),
                                }}
                              >
                                <span className="text-[9px] leading-tight font-mono text-white/90 line-clamp-2">
                                  {cell.index?.replace(/^T-\d/, "") ??
                                    (cell.source === "runtime-shadow"
                                      ? "SH"
                                      : cell.stableId.slice(0, 8))}
                                </span>
                                <span className="text-[10px] font-semibold tabular-nums text-white">
                                  {metric === "strength"
                                    ? `${Math.round(value * 100)}%`
                                    : value}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
          <p className="text-xs text-gray-02 mt-3">
            Layout inspired by the{" "}
            <a
              href="https://www.transitionelements.org/3-transition-elements/"
              target="_blank"
              rel="noreferrer"
              className="text-blue-03 hover:underline"
            >
              Transition Elements catalogue
            </a>
            . Cells are only TEFs present in our extracts — not the full
            catalogue.
            {gateRates.hasAnyGateData
              ? " Header match rates use pipeline gate domains."
              : ""}
            {showEmissions
              ? emissionShares.totalTonnes > 0
                ? " Emission bars use latest territorial sector totals in scope."
                : " No sector emissions matched this scope yet."
              : ""}
          </p>
        </div>
      )}

      {selected ? (
        <TefDetailPanel
          key={selected.stableId}
          cell={selected}
          impliedFilter={tefImplied}
          onImpliedFilterChange={onTefImpliedChange}
        />
      ) : cells.length > 0 ? (
        <p className="text-sm text-gray-02 rounded-lg border border-gray-03/30 bg-gray-04/40 p-4">
          Click a TEF cell to see which municipalities and measures matched it.
        </p>
      ) : null}
    </div>
  );
}

const SOURCE_SWATCH_CLASS = {
  official: "border-black/20 bg-gray-03/60",
  proposed: "border-dashed border-orange-03 bg-gray-03/30",
  "runtime-shadow": "border-dashed border-pink-03 bg-gray-03/30",
} as const;

/**
 * Explains the three TEF kinds. Catalogue cells use a dashed orange / pink
 * border, 3D cubes a dot of the same colour.
 */
function TefSourceLegend() {
  return (
    <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-gray-02">
      {(["official", "proposed", "runtime-shadow"] as const).map((source) => (
        <span
          key={source}
          className="inline-flex items-center gap-2"
          title={TEF_SOURCE_DESCRIPTION[source]}
        >
          <span
            className={cn(
              "inline-block w-3.5 h-3.5 rounded-sm border-2",
              SOURCE_SWATCH_CLASS[source],
            )}
          />
          <span>
            <span className="text-gray-01 font-medium">
              {TEF_SOURCE_LABEL[source]}
            </span>{" "}
            · {TEF_SOURCE_DESCRIPTION[source]}
          </span>
        </span>
      ))}
    </div>
  );
}

function SectorHeader({
  label,
  code,
  cellCount,
  rgb,
  gate,
  emissions,
  showEmissions,
}: {
  label: string;
  code: string;
  cellCount: number;
  rgb: readonly [number, number, number];
  gate: SectorGateMatchRate | null;
  emissions: SectorEmissionShare | null;
  showEmissions: boolean;
}) {
  return (
    <div
      className="text-center text-xs font-semibold uppercase tracking-wide text-gray-01 rounded-t-md px-2 py-1.5 mb-1 space-y-1 min-w-[7rem]"
      style={{
        backgroundColor: tefCellFill(rgb, 0.55),
      }}
    >
      <div>{label}</div>
      <div className="text-[10px] font-normal text-gray-01/80 normal-case tracking-normal">
        {code} · {cellCount}
      </div>
      {gate ? (
        <div className="normal-case tracking-normal space-y-0.5">
          <div
            className="text-[10px] font-medium text-gray-01/90 tabular-nums"
            title="Confirmed TEF matches among activity shifts gated to this top domain"
          >
            {gate.matched}/{gate.gated} matched
          </div>
          <div className="h-1 rounded-full bg-black/25 overflow-hidden">
            <div
              className={cn(
                "h-full rounded-full",
                (gate.rate ?? 0) >= 0.5 ? "bg-white/90" : "bg-orange-03",
              )}
              style={{ width: `${Math.round((gate.rate ?? 0) * 100)}%` }}
            />
          </div>
        </div>
      ) : null}
      {showEmissions && emissions ? (
        <div className="normal-case tracking-normal space-y-0.5">
          <div
            className="text-[10px] font-medium text-gray-01/90 tabular-nums"
            title={`${Math.round(emissions.tonnes).toLocaleString()} t CO₂e (latest year, mapped buckets)`}
          >
            {Math.round(emissions.share * 100)}% emissions
          </div>
          <div className="h-1.5 rounded-full bg-black/25 overflow-hidden">
            <div
              className="h-full rounded-full bg-blue-03"
              style={{
                width: `${Math.round(emissions.share * 100)}%`,
              }}
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}
