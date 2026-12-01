import { useMemo } from "react";
import { cn } from "@/lib/utils";
import { ViewModePills } from "@/ui/view-mode-pills";
import type { ExploreMunicipalityRecord } from "../lib/explore-types";
import { foldRegionName, namesMatch } from "../lib/municipality-names";
import {
  HEXAGON_CENTER,
  HEXAGON_LABEL_ANCHORS,
  HEXAGON_VERTICES,
  buildActivityShiftBalanceModel,
  filterRecordsForShiftBalance,
  hexGuideRingPoints,
  hexagonPolygonPoints,
  listShiftBalancePlaces,
  type ActivityShiftBalanceModel,
  type ShiftsBalanceScope,
} from "../lib/explore-shift-balance";

const AXIS_COLORS = [
  "text-blue-03",
  "text-green-03",
  "text-orange-02",
  "text-pink-03",
  "text-teal-03",
  "text-amber-02",
] as const;

const AXIS_BAR_COLORS = [
  "bg-blue-03/80",
  "bg-green-03/80",
  "bg-orange-02/80",
  "bg-pink-03/80",
  "bg-teal-03/80",
  "bg-amber-02/80",
] as const;

function HexagonSvg({ model }: { model: ActivityShiftBalanceModel }) {
  const strengths = model.axes.map((a) => a.strength);
  const polygon = hexagonPolygonPoints(strengths);

  return (
    <svg
      viewBox="-20 -18 140 136"
      className="w-full max-w-[480px] mx-auto aspect-square"
      role="img"
      aria-label="Six-axis activity-shift type balance hexagon"
    >
      {[0.33, 0.66, 1].map((f) => (
        <polygon
          key={f}
          points={hexGuideRingPoints(f)}
          fill="none"
          className="stroke-gray-03/50"
          strokeWidth={0.55}
        />
      ))}
      <polygon
        points={hexGuideRingPoints(1)}
        fill="none"
        className="stroke-gray-03/80"
        strokeWidth={1}
      />
      {HEXAGON_VERTICES.map((v, i) => (
        <line
          key={`spoke-${i}`}
          x1={HEXAGON_CENTER.x}
          y1={HEXAGON_CENTER.y}
          x2={v.x}
          y2={v.y}
          className="stroke-gray-03/40"
          strokeWidth={0.5}
        />
      ))}
      <polygon
        points={polygon}
        className="fill-blue-03/25 stroke-blue-03"
        strokeWidth={1.3}
        strokeLinejoin="round"
      />
      {HEXAGON_VERTICES.map((v, i) => (
        <circle
          key={`vertex-${i}`}
          cx={v.x}
          cy={v.y}
          r={1.5}
          className="fill-gray-02"
        />
      ))}
      {HEXAGON_LABEL_ANCHORS.map((anchor, i) => {
        const axis = model.axes[i]!;
        return (
          <text
            key={axis.id}
            x={anchor.x}
            y={anchor.y}
            textAnchor={anchor.anchor}
            className={cn("fill-current text-[3.8px]", AXIS_COLORS[i])}
          >
            <tspan x={anchor.x} dy="0" className="font-medium">
              {axis.shortLabel}
            </tspan>
            <tspan x={anchor.x} dy="4.6" className="fill-gray-02 text-[3.2px]">
              {axis.count}
            </tspan>
          </text>
        );
      })}
    </svg>
  );
}

export function ActivityShiftBalanceHexagon({
  records,
  scope,
  onScopeChange,
  placeName,
  onPlaceNameChange,
  className,
}: {
  records: ExploreMunicipalityRecord[];
  scope: ShiftsBalanceScope;
  onScopeChange: (scope: ShiftsBalanceScope) => void;
  placeName: string | null;
  onPlaceNameChange: (name: string) => void;
  className?: string;
}) {
  const places = useMemo(
    () => (scope === "all" ? [] : listShiftBalancePlaces(records, scope)),
    [records, scope],
  );
  const effectivePlace =
    scope === "all"
      ? null
      : (places.find((name) =>
          placeName
            ? scope === "municipality"
              ? namesMatch(name, placeName)
              : foldRegionName(name) === foldRegionName(placeName)
            : false,
        ) ??
        places[0] ??
        null);

  const scopedRecords = useMemo(
    () => filterRecordsForShiftBalance(records, scope, effectivePlace),
    [records, scope, effectivePlace],
  );

  const model = useMemo(
    () =>
      buildActivityShiftBalanceModel(
        scopedRecords,
        scope === "all" ? null : effectivePlace,
      ),
    [scopedRecords, scope, effectivePlace],
  );

  return (
    <section
      className={cn(
        "rounded-[24px] border border-gray-03/40 bg-gray-05/30 px-5 py-5 space-y-4",
        className,
      )}
    >
      <div className="flex flex-wrap gap-2 items-center">
        <ViewModePills
          options={[
            { value: "all", label: "All plans" },
            { value: "region", label: "Region" },
            { value: "municipality", label: "Kommun" },
          ]}
          value={scope}
          onValueChange={onScopeChange}
          ariaLabel="Activity-shift balance scope"
        />
        {scope !== "all" ? (
          <select
            value={effectivePlace ?? ""}
            onChange={(e) => onPlaceNameChange(e.target.value)}
            className="text-sm bg-gray-04 border border-gray-03/50 text-gray-01 rounded px-3 py-2"
          >
            {places.length === 0 ? (
              <option value="">No places with activity shifts</option>
            ) : (
              places.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))
            )}
          </select>
        ) : null}
        <span className="text-sm text-gray-02">
          {model.totalShifts} typed shifts · {model.measureCount} measures ·{" "}
          {model.municipalityCount} kommun
          {model.municipalityCount === 1 ? "" : "er"}
        </span>
      </div>

      <div className="max-w-2xl">
        <div className="text-[11px] uppercase tracking-wide text-gray-02">
          Activity-shift type balance
          {model.scopeLabel ? ` · ${model.scopeLabel}` : " · all plans"}
        </div>
        <h3 className="text-lg text-gray-01 font-medium mt-0.5">
          Six kinds of physical change — not one quality score
        </h3>
        <p className="text-sm text-gray-02 mt-1 leading-relaxed">
          Each corner is a pipeline activity-shift category. Spoke length is
          relative to the dominant type in this scope (count / max), so an even
          mix reads as a regular hexagon and a single dominant type reads as a
          spike.
        </p>
      </div>

      {model.totalShifts === 0 ? (
        <p className="text-sm text-gray-02 rounded-lg border border-gray-03/30 p-4">
          No typed activity shifts in this scope yet.
        </p>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)] items-center">
          <HexagonSvg model={model} />
          <ul className="space-y-1.5">
            {model.axes.map((axis, i) => (
              <li
                key={axis.id}
                className="rounded-xl border border-gray-03/40 bg-gray-04/40 px-3 py-1.5"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span
                    className={cn(
                      "text-xs font-medium",
                      AXIS_COLORS[i] ?? "text-gray-01",
                    )}
                  >
                    {axis.label}
                  </span>
                  <span className="text-xs tabular-nums text-gray-01">
                    {axis.display}
                  </span>
                </div>
                <div className="mt-1 h-1 rounded-full bg-gray-03/50 overflow-hidden">
                  <div
                    className={cn(
                      "h-full rounded-full",
                      AXIS_BAR_COLORS[i] ?? "bg-gray-03",
                      axis.strength == null && "bg-gray-03",
                    )}
                    style={{
                      width: `${Math.round((axis.strength ?? 0) * 100)}%`,
                    }}
                  />
                </div>
                <p className="text-[10px] text-gray-02 mt-1 leading-snug">
                  {axis.hint}
                </p>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
