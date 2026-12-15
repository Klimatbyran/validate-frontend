import { useMemo } from "react";
import { MethodologyPanel } from "./MethodologyPanel";
import { GoalAtlasView } from "./GoalAtlasView";
import {
  trackMunicipalityGoals,
  type GoalTrackStatus,
} from "../lib/explore-goals";
import {
  GOAL_STATUS_DESCRIPTION,
  GOAL_STATUS_LABEL,
  type GoalAtlasItem,
} from "../lib/explore-goal-groups";
import type {
  ExploreDataset,
  GoalsGroupById,
  GoalsLayoutId,
} from "../lib/explore-types";
import { namesMatch } from "../lib/municipality-names";
import { cn } from "@/lib/utils";
import { ViewModePills } from "@/ui/view-mode-pills";

const STATUS_CLASS: Record<GoalTrackStatus, string> = {
  "on-track": "bg-green-03/15 text-green-03 border-green-03/30",
  ahead: "bg-blue-03/15 text-blue-03 border-blue-03/30",
  "off-track": "bg-pink-03/15 text-pink-03 border-pink-03/30",
  "too-early": "bg-gray-03/30 text-gray-02 border-gray-03/30",
  "missing-emissions": "bg-orange-03/15 text-orange-03 border-orange-03/30",
  "boundary-mismatch": "bg-orange-03/10 text-orange-03 border-orange-03/25",
  historic: "bg-gray-03/25 text-gray-02 border-gray-03/30",
  "not-quantified": "bg-gray-03/20 text-gray-02 border-gray-03/30",
};

const BOUNDARY_LABEL: Record<string, string> = {
  TERRITORIAL: "territorial",
  CONSUMPTION: "consumption-based",
  MUNICIPAL_ORGANISATION: "municipal organisation",
  NOT_STATED: "boundary not stated",
};

export function GoalTrackingView({
  dataset,
  selectedName,
  onSelectName,
  layout,
  onLayoutChange,
  groupBy,
  onGroupByChange,
  atlasScope,
  onAtlasScopeChange,
}: {
  dataset: ExploreDataset;
  selectedName: string | null;
  onSelectName: (name: string) => void;
  layout: GoalsLayoutId;
  onLayoutChange: (layout: GoalsLayoutId) => void;
  groupBy: GoalsGroupById;
  onGroupByChange: (groupBy: GoalsGroupById) => void;
  atlasScope: "selected" | "all";
  onAtlasScopeChange: (scope: "selected" | "all") => void;
}) {
  const selected =
    dataset.municipalities.find((row) =>
      namesMatch(row.name, selectedName ?? ""),
    ) ??
    dataset.municipalities.find((row) => row.goals.length > 0) ??
    dataset.municipalities[0] ??
    null;
  const nowYear = new Date().getFullYear();
  const rows = selected
    ? trackMunicipalityGoals(selected, dataset.sectorEmissions, nowYear)
    : [];

  const atlasItems = useMemo(() => {
    const records =
      atlasScope === "all" || !selected ? dataset.municipalities : [selected];
    const items: GoalAtlasItem[] = [];
    for (const record of records) {
      const tracked = trackMunicipalityGoals(
        record,
        dataset.sectorEmissions,
        nowYear,
      );
      tracked.forEach((row, index) => {
        items.push({
          id: `${record.id}:${row.goal.id || index}`,
          municipalityId: record.id,
          municipalityName: record.name,
          row,
        });
      });
    }
    return items;
  }, [
    atlasScope,
    dataset.municipalities,
    dataset.sectorEmissions,
    nowYear,
    selected,
  ]);

  const focusMunicipality = (name: string) => {
    onSelectName(name);
    onAtlasScopeChange("selected");
  };

  const classifiedCount = dataset.municipalities.filter(
    (row) => row.climateTargetCount != null,
  ).length;

  return (
    <div className="space-y-4">
      <MethodologyPanel
        data="Goals: pipeline Commitment rows with climateTarget === true (classifyCommitmentHistoric). Trajectory: sum of territorial sector tonnes for the closest year to baseYear and to now (Unearth/SMHI). Enabling / historic / emissionsBoundary come from the same climate-target marker."
        calculation="If a goal has a % reduction path (REDUCE_BY + % or net-zero-like type), baseYear, and climateTargetYear, and boundary is territorial or not stated: expected remaining share = 1 − (p/100) × elapsed. Actual remaining = latest total / baseline total. Off-track if actual remaining is >5pp above the linear path; ahead if >5pp below. Atlas clusters by reduction band, track status, deadline, emissions boundary, or target type."
        extra={`Only ${classifiedCount} of ${dataset.municipalities.length} municipalities have climate-target classification yet — older runs show empty until re-processed. Consumption and municipal-organisation targets stay listed but are marked "Wrong emissions series" against territorial totals.`}
      />

      <GoalStatusLegend />

      <div className="flex flex-wrap gap-2 items-center">
        <ViewModePills
          options={[
            { value: "list", label: "List" },
            { value: "atlas", label: "Atlas" },
          ]}
          value={layout}
          onValueChange={onLayoutChange}
          ariaLabel="Goal tracking layouts"
        />

        {layout === "list" || atlasScope === "selected" ? (
          <select
            value={selected?.name ?? ""}
            onChange={(e) => onSelectName(e.target.value)}
            className="text-sm bg-gray-04 border border-gray-03/50 text-gray-01 rounded px-3 py-2"
          >
            {dataset.municipalities.map((row) => (
              <option key={row.id} value={row.name}>
                {row.name} (
                {row.climateTargetCount == null
                  ? "unclassified"
                  : `${row.goals.length} target${row.goals.length === 1 ? "" : "s"}`}
                )
              </option>
            ))}
          </select>
        ) : null}

        {layout === "atlas" ? (
          <div className="flex rounded-lg overflow-hidden border border-gray-03/40 text-sm">
            {(
              [
                ["selected", "This municipality"],
                ["all", "All plans"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => onAtlasScopeChange(value)}
                className={cn(
                  "px-3 py-2",
                  atlasScope === value
                    ? "bg-gray-03/50 text-gray-01"
                    : "text-gray-02 hover:text-gray-01",
                )}
              >
                {label}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      {layout === "atlas" ? (
        <GoalAtlasView
          items={atlasItems}
          groupBy={groupBy}
          onGroupByChange={onGroupByChange}
          nowYear={nowYear}
          onFocusMunicipality={focusMunicipality}
        />
      ) : selected && selected.climateTargetCount == null ? (
        <p className="text-sm text-gray-02">
          This plan has not been climate-target classified yet. Re-run
          classifyCommitmentHistoric (or a full pipeline) to populate targets.
        </p>
      ) : selected && rows.length === 0 ? (
        <p className="text-sm text-gray-02">
          No climate targets marked on this municipality&apos;s latest plan.
        </p>
      ) : (
        <div className="space-y-3">
          {rows.map((row) => (
            <GoalCard key={row.goal.id} row={row} />
          ))}
        </div>
      )}
    </div>
  );
}

function GoalCard({
  row,
}: {
  row: ReturnType<typeof trackMunicipalityGoals>[number];
}) {
  const boundary =
    BOUNDARY_LABEL[row.goal.scope] ?? row.goal.scope.toLowerCase();
  return (
    <div className="rounded-lg border border-gray-03/30 bg-gray-04/50 p-4 space-y-2">
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm text-gray-01">{row.goal.description}</p>
        <span
          className={cn(
            "shrink-0 text-xs font-semibold px-2 py-0.5 rounded-full border cursor-help",
            STATUS_CLASS[row.status],
          )}
          title={GOAL_STATUS_DESCRIPTION[row.status]}
        >
          {GOAL_STATUS_LABEL[row.status]}
        </span>
      </div>
      <div className="flex flex-wrap gap-2 text-xs text-gray-02">
        {row.goal.targetType ? (
          <span>{row.goal.targetType.replace(/_/g, " ").toLowerCase()}</span>
        ) : null}
        <span>{boundary}</span>
        {row.goal.sector ? <span>sector: {row.goal.sector}</span> : null}
        {row.goal.enablingTarget ? <span>enabling</span> : null}
        {row.goal.horizon ? (
          <span>{row.goal.horizon.replace(/_/g, " ").toLowerCase()}</span>
        ) : null}
        {row.goal.reductionPercent != null ? (
          <span className="tabular-nums">
            {row.goal.reductionPercent}% · {row.goal.baselineYear ?? "?"}→
            {row.goal.targetYear ?? "?"}
          </span>
        ) : row.goal.targetValue != null ? (
          <span className="tabular-nums">
            {row.goal.targetDirection === "REDUCE_BY" ? "−" : "≤ "}
            {row.goal.targetValue}
            {row.goal.targetUnit === "%"
              ? " %"
              : row.goal.targetUnit
                ? ` ${row.goal.targetUnit}`
                : ""}
            {row.goal.targetYear != null ? ` by ${row.goal.targetYear}` : ""}
          </span>
        ) : null}
      </div>
      {row.actualRemainingShare != null &&
      row.expectedRemainingShare != null ? (
        <div className="space-y-1">
          <div className="h-2 rounded-full bg-gray-03/30 relative">
            <div
              className="absolute inset-y-0 left-0 rounded-full bg-blue-03/70"
              style={{
                width: `${Math.min(100, Math.round(row.expectedRemainingShare * 100))}%`,
              }}
            />
            <div
              className="absolute top-1/2 -translate-y-1/2 w-1.5 h-3 rounded-sm bg-gray-01"
              style={{
                left: `${Math.min(100, Math.round(row.actualRemainingShare * 100))}%`,
              }}
            />
          </div>
          <div className="text-[11px] text-gray-02">
            Bar = linear expected remaining. Tick = actual remaining from
            territorial totals
            {row.latestYear ? ` (${row.latestYear})` : ""}.
          </div>
        </div>
      ) : null}
      <p className="text-xs text-gray-02">{row.explanation}</p>
    </div>
  );
}

const LEGEND_ORDER: GoalTrackStatus[] = [
  "on-track",
  "ahead",
  "off-track",
  "too-early",
  "missing-emissions",
  "boundary-mismatch",
  "historic",
  "not-quantified",
];

/** What each status pill means; collapsed by default to keep the view short. */
function GoalStatusLegend() {
  return (
    <details className="rounded-lg border border-gray-03/30 bg-gray-04/40 px-4 py-2 text-sm">
      <summary className="cursor-pointer text-gray-01 select-none">
        What do the statuses mean?
      </summary>
      <dl className="mt-3 mb-1 grid gap-x-4 gap-y-2 sm:grid-cols-[max-content_1fr]">
        {LEGEND_ORDER.map((status) => (
          <div key={status} className="contents">
            <dt>
              <span
                className={cn(
                  "inline-block text-xs font-semibold px-2 py-0.5 rounded-full border",
                  STATUS_CLASS[status],
                )}
              >
                {GOAL_STATUS_LABEL[status]}
              </span>
            </dt>
            <dd className="text-gray-02">{GOAL_STATUS_DESCRIPTION[status]}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}
