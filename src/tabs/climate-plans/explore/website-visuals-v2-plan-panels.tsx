import { useState } from "react";
import { cn } from "@/lib/utils";
import {
  formatConcretenessScore,
  type ActionConcretenessResult,
} from "../lib/action-concreteness-score";
import type {
  WebsiteV2ClimateTargets,
  WebsiteV2NetZeroTarget,
  WebsiteV2Target2030,
} from "../lib/website-v2-climate-targets";
import type { EmissionsVsActionsRow } from "../lib/website-v2-kpis";

const pct = (share: number) => Math.round(share * 100);

function scopeNote(scope: string): string | null {
  if (scope === "MUNICIPAL_ORGANISATION")
    return "Covers the municipality’s own operations only";
  if (scope === "CONSUMPTION") return "Consumption-based emissions";
  return null;
}

const ENABLING_HINT =
  "The municipality commits to creating the conditions for this, not to reaching it directly.";

function netZeroValue(target: WebsiteV2NetZeroTarget): string {
  return `${target.type === "CLIMATE_NEUTRAL" ? "Climate neutral" : "Net zero"} by ${target.year}`;
}

function target2030Value(target: WebsiteV2Target2030): string {
  return `−${Math.round(target.reductionPercent)}% by 2030`;
}

function target2030Detail(target: WebsiteV2Target2030): string {
  return [
    target.baseYear != null
      ? `Compared with ${target.baseYear}`
      : "Base year not stated",
    scopeNote(target.scope),
  ]
    .filter(Boolean)
    .join(" · ");
}

function TargetCard({
  label,
  value,
  detail,
  quote,
  tone,
  enabling = false,
  alsoEnabling,
}: {
  label: string;
  value: string;
  detail?: string | null;
  quote?: string;
  tone: "set" | "none" | "unknown" | "count";
  /** The lead target is an enabling one (no direct target found). */
  enabling?: boolean;
  /** An enabling target shown under a direct one. */
  alsoEnabling?: { value: string; detail?: string | null; quote: string };
}) {
  return (
    <div className="rounded-2xl border border-gray-03/40 bg-gray-05/40 px-4 py-4 space-y-1.5">
      <div className="text-[11px] uppercase tracking-wide text-gray-02">
        {label}
      </div>
      <div
        className={cn(
          "text-2xl md:text-3xl font-medium tabular-nums",
          tone === "set" && "text-blue-03",
          tone === "count" && "text-orange-02",
          (tone === "none" || tone === "unknown") && "text-gray-02",
        )}
      >
        {value}
      </div>
      {enabling ? (
        <p className="text-xs text-gray-02">
          <span className="mr-1.5 rounded-full border border-orange-03/40 bg-orange-03/10 px-2 py-0.5 text-[10px] uppercase tracking-wide text-orange-02">
            Enabling target
          </span>
          {ENABLING_HINT}
        </p>
      ) : null}
      {detail ? <p className="text-xs text-gray-02">{detail}</p> : null}
      {quote ? (
        <p className="text-xs text-gray-02 italic line-clamp-2" title={quote}>
          “{quote}”
        </p>
      ) : null}
      {alsoEnabling ? (
        <div className="mt-2 border-t border-gray-03/30 pt-2 space-y-1 text-xs text-gray-02">
          <p>
            <span className="text-gray-01">Also aims to enable: </span>
            {alsoEnabling.value}
            {alsoEnabling.detail ? ` · ${alsoEnabling.detail}` : ""}
          </p>
          <p className="italic line-clamp-2" title={alsoEnabling.quote}>
            “{alsoEnabling.quote}”
          </p>
        </div>
      ) : null}
    </div>
  );
}

export function TargetsSummaryV2({
  targets,
  actionCount,
}: {
  targets: WebsiteV2ClimateTargets | null;
  actionCount: number;
}) {
  const netZero = targets?.netZero ?? targets?.netZeroEnabling ?? null;
  const netZeroAlso = targets?.netZero ? targets.netZeroEnabling : null;
  const by2030 = targets?.by2030 ?? targets?.by2030Enabling ?? null;
  const by2030Also = targets?.by2030 ? targets.by2030Enabling : null;
  const missing = targets == null ? "Not checked yet" : "None found";
  return (
    <section className="space-y-3" aria-label="Targets in the plan">
      <div className="text-[11px] uppercase tracking-wide text-gray-02">
        Targets in the plan
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <TargetCard
          label="Net-zero target"
          value={netZero ? netZeroValue(netZero) : missing}
          detail={netZero ? scopeNote(netZero.scope) : null}
          quote={netZero?.text}
          tone={netZero ? "set" : targets == null ? "unknown" : "none"}
          enabling={netZero?.enabling}
          alsoEnabling={
            netZeroAlso
              ? {
                  value: netZeroValue(netZeroAlso),
                  detail: scopeNote(netZeroAlso.scope),
                  quote: netZeroAlso.text,
                }
              : undefined
          }
        />
        <TargetCard
          label="2030 target"
          value={by2030 ? target2030Value(by2030) : missing}
          detail={by2030 ? target2030Detail(by2030) : null}
          quote={by2030?.text}
          tone={by2030 ? "set" : targets == null ? "unknown" : "none"}
          enabling={by2030?.enabling}
          alsoEnabling={
            by2030Also
              ? {
                  value: target2030Value(by2030Also),
                  detail: target2030Detail(by2030Also),
                  quote: by2030Also.text,
                }
              : undefined
          }
        />
        <TargetCard
          label="Climate Plan Actions"
          value={String(actionCount)}
          detail="Unique climate actions, near-duplicates merged. Volume only."
          tone="count"
        />
      </div>
    </section>
  );
}

export function EmissionsVsActionsChartV2({
  rows,
  coverage,
  uncountedShare,
}: {
  rows: EmissionsVsActionsRow[];
  coverage: number | null;
  /** Work machinery + product use as a share (0–1) of local emissions. */
  uncountedShare: number | null;
}) {
  if (rows.length === 0) {
    return (
      <p className="text-sm text-gray-02">
        No sector emissions data for this municipality.
      </p>
    );
  }
  const covered = rows.filter((r) => r.covered);
  const anyActions = rows.some((r) => r.measureCount > 0);
  const scale = Math.max(
    ...rows.map((r) => Math.max(r.emissionShare, r.actionShare)),
    0.01,
  );

  return (
    <div className="space-y-3">
      <p className="text-sm text-gray-01">
        {!anyActions
          ? "None of the plan’s actions could be linked to an emission sector yet."
          : covered.length === 0
            ? "No sector has 2 or more specific activity shifts yet, so no emissions count as covered."
            : `Specific actions cover ${pct(coverage ?? 0)}% of local emissions in these sectors: ${covered.map((r) => r.label).join(", ")}.`}
      </p>
      <div
        role="group"
        aria-label="Diverging bar chart: each sector’s share of local emissions in these sectors on the left and share of the plan’s sector-linked actions on the right"
        className="space-y-1.5"
      >
        <div className="grid grid-cols-2 text-[10px] uppercase tracking-wide">
          <span className="text-right pr-2 text-gray-02">
            ← Share of emissions
          </span>
          <span className="pl-2 text-blue-03">Share of plan actions →</span>
        </div>
        {rows.map((row) => (
          <div
            key={row.sectorId}
            className={cn(
              "rounded-md px-2 py-1 text-sm",
              row.covered && "bg-blue-03/10",
            )}
          >
            <div className="mb-0.5 flex items-center justify-center gap-2 text-xs">
              <span
                className={
                  row.covered ? "text-gray-01 font-medium" : "text-gray-02"
                }
              >
                {row.label}
              </span>
              {row.covered ? (
                <span className="rounded-full border border-blue-03/40 px-1.5 text-[10px] uppercase tracking-wide text-blue-03">
                  Covered
                </span>
              ) : null}
              <span className="text-[10px] tabular-nums text-gray-02">
                {row.specificShiftCount} specific shift
                {row.specificShiftCount === 1 ? "" : "s"}
              </span>
            </div>
            <div className="grid grid-cols-2 items-center">
              <div className="flex items-center justify-end gap-1.5 border-r border-gray-01/60 pr-1 h-5">
                <span className="text-xs tabular-nums text-gray-02">
                  {pct(row.emissionShare)}%
                </span>
                <div
                  aria-hidden
                  className={cn(
                    "h-3 rounded-l",
                    row.covered ? "bg-gray-01/70" : "bg-gray-02/50",
                  )}
                  style={{ width: `${(row.emissionShare / scale) * 80}%` }}
                />
              </div>
              <div className="flex items-center gap-1.5 pl-1 h-5">
                <div
                  aria-hidden
                  className="h-3 rounded-r bg-blue-03/80"
                  style={{ width: `${(row.actionShare / scale) * 80}%` }}
                />
                <span
                  className={cn(
                    "text-xs tabular-nums",
                    row.measureCount > 0 ? "text-blue-03" : "text-pink-03",
                  )}
                >
                  {row.measureCount > 0
                    ? `${pct(row.actionShare)}%`
                    : "None found"}
                </span>
              </div>
            </div>
          </div>
        ))}
      </div>
      {uncountedShare != null ? (
        <p className="border-t border-gray-03/40 pt-2 text-xs text-gray-02">
          Not counted: {pct(uncountedShare)}% of local emissions come from work
          machinery and product use. These don’t fit any of the six sectors, so
          they are left out of the bars and of emissions coverage.
        </p>
      ) : null}
      <p className="text-[11px] text-gray-02">
        Emissions share = share of local emissions that map to these sectors
        (international transport, work machinery and product use left out).
        Action share = actions linked to a sector ÷ all sector links; an action
        linked to two sectors counts in both. Covered = at least 2 specific
        shifts in the sector.
      </p>
    </div>
  );
}

const SLOTS = ["who", "what", "when", "how"] as const;
const INITIAL_SHIFTS = 4;

export function ClarityTransitionListV2({
  result,
}: {
  result: ActionConcretenessResult;
}) {
  const [open, setOpen] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const transitions = result.transitions;
  if (transitions.length === 0) {
    return (
      <p className="text-xs text-gray-02">
        No activity shifts (like car → cycling) found in this plan yet.
      </p>
    );
  }
  const visible = showAll ? transitions : transitions.slice(0, INITIAL_SHIFTS);
  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 text-left"
      >
        <span className="text-xs text-gray-01 font-medium">
          Most specific action per shift{" "}
          <span className="text-gray-02 tabular-nums">
            ({transitions.length})
          </span>
        </span>
        <span className="text-xs text-blue-03 shrink-0">
          {open ? "Hide" : "Show"}
        </span>
      </button>
      {open ? (
        <>
          <ul className="space-y-2">
            {visible.map((t) => (
              <li
                key={t.transition}
                className="rounded-xl border border-gray-03/40 bg-gray-04/40 px-3 py-2.5"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-sm text-gray-01">{t.transition}</span>
                  <span className="text-sm tabular-nums text-blue-03">
                    {formatConcretenessScore(t.best.score)}
                  </span>
                </div>
                <p className="text-xs text-gray-02 mt-0.5 line-clamp-2">
                  {t.best.measureText}
                </p>
                <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                  {SLOTS.map((slot) => (
                    <span
                      key={slot}
                      className={cn(
                        "text-[10px] uppercase rounded-full px-2 py-0.5",
                        t.best[slot] === 1
                          ? "bg-blue-03/15 text-blue-03"
                          : "bg-gray-03/40 text-gray-02 line-through",
                      )}
                    >
                      {slot}
                    </span>
                  ))}
                  {t.measureCount > 1 ? (
                    <span className="text-[10px] text-gray-02 ml-auto">
                      best of {t.measureCount} actions
                    </span>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
          {transitions.length > INITIAL_SHIFTS ? (
            <button
              type="button"
              onClick={() => setShowAll((v) => !v)}
              className="text-xs text-blue-03 hover:underline"
            >
              {showAll ? "Show fewer" : `Show all ${transitions.length} shifts`}
            </button>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
