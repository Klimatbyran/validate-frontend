import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  AlertTriangle,
  ChevronsDown,
  ChevronsUp,
  FileText,
  Loader2,
  RefreshCw,
  RotateCw,
} from "lucide-react";
import { toast } from "sonner";
import { useI18n } from "@/contexts/I18nContext";
import { StatusPill } from "@/components/StatusPill";
import { Button } from "@/ui/button";
import type { QueueJob } from "@/lib/types";
import { getQueueDisplayName } from "@/lib/workflow-config";
import {
  getClimatePlansPipelineWebhookUrl,
  CLIMATE_PLANS_PIPELINE_REPORT_TYPE_SLUG,
} from "@/config/api-env";
import { createJobsFromUrls } from "@/tabs/upload/lib/upload-api";
import { JobDetailsDialog } from "@/tabs/jobbstatus/components/job-details/JobDetailsDialog";
import {
  useClimatePipelinePlans,
  toSwimlaneStatus,
  type ClimatePipelinePlan,
  type PipelineStepRun,
} from "./hooks/useClimatePipelinePlans";
import { StepResultDialog } from "./components/StepResultDialog";
import { AddMissingCommitmentsButton } from "./components/AddMissingCommitmentsButton";
import { SUPPLEMENT_STEP } from "./lib/supplementRun";
import {
  usePdfParsingJobs,
  derivePdfJobStatus,
  toQueueJobPlaceholder,
  PDF_PARSING_QUEUES,
} from "./hooks/usePdfParsingJobs";
import { ReviewingAsField } from "./components/ReviewingAsField";
import { RecoveredImagesGallery } from "./components/RecoveredImagesGallery";
import { useRecoveredImages } from "./hooks/useRecoveredImages";

const COMMITMENT_STEPS = [
  "extractMunicipality",
  "extractCommitments",
  // Parallel branch off extractCommitments, not part of the
  // filterCommitmentsClimate -> ... chain — see startWorkers.ts.
  "groupDocumentReferences",
  "filterCommitmentsClimate",
  "filterCommitmentsActionable",
  // Parallel branch off filterCommitmentsClimate, alongside
  // filterCommitmentsActionable -- marks (never filters) a commitment
  // reporting an already-closed outcome. Not part of the
  // groupCommitmentsSimilar/Themes chain -- see startWorkers.ts.
  "classifyCommitmentHistoric",
  "groupCommitmentsSimilar",
  "groupCommitmentsThemes",
] as const;

const MEASURE_STEPS = [
  "extractMeasures",
  "scoreMeasures",
  "classifyActivityShiftTypes",
  "matchTransitionElements",
] as const;

/** COMMITMENT_STEPS, plus the add-on run's step (right after
 * extractCommitments) when `runs` include one -- only plans that have had
 * an add-on run show its pill. */
function commitmentStepsFor(runs: PipelineStepRun[]): string[] {
  if (!runs.some((r) => r.step === SUPPLEMENT_STEP))
    return [...COMMITMENT_STEPS];
  const steps: string[] = [...COMMITMENT_STEPS];
  steps.splice(steps.indexOf("extractCommitments") + 1, 0, SUPPLEMENT_STEP);
  return steps;
}

/** Not a real BullMQ step — a synthetic pseudo-step id StepResultDialog
 * recognizes to show extractCommitments' collected document-reference
 * side-output as its own flat list, opened from the badge below rather
 * than a step pill. */
const DOCUMENT_REFERENCES_STEP = "documentReferences";

/** Swimlane order for StepResultDialog prev/next arrows (PDF-parse pills
 * use a different dialog and are not included). */
function detailViewSteps(plan: ClimatePipelinePlan): string[] {
  const steps: string[] = commitmentStepsFor(plan.pipelineSteps);
  if (plan.documentReferenceCount > 0) {
    steps.push(DOCUMENT_REFERENCES_STEP);
  }
  steps.push(...MEASURE_STEPS);
  return steps;
}

function adjacentDetailSteps(
  plan: ClimatePipelinePlan,
  step: string,
): { prev: string | null; next: string | null } {
  const steps = detailViewSteps(plan);
  const index = steps.indexOf(step);
  if (index < 0) return { prev: null, next: null };
  return {
    prev: index > 0 ? steps[index - 1]! : null,
    next: index < steps.length - 1 ? steps[index + 1]! : null,
  };
}

interface PlanRowProps {
  plan: ClimatePipelinePlan;
  /** The municipality's own several ClimatePlan rows (its klimatplan, a
   * companion åtgärdsplan, ...) each need their own swimlane — this is
   * that specific document's own label, not the municipality's name
   * (which lives in the group header above, once per municipality, not
   * repeated on every document's row). Falls back to a generic label
   * when documentTitle wasn't extracted (e.g. an older plan from before
   * that field existed) so a second document is never indistinguishable
   * from the first. */
  title: string;
  /** Only passed for an ungrouped (single-document) municipality — a
   * grouped one shows this once on the group header instead, not
   * repeated on every sibling document's own row. */
  county?: string | null;
  onStepClick: (
    plan: ClimatePipelinePlan,
    step: string,
    runId?: string,
  ) => void;
  onPdfJobClick: (job: QueueJob, planId: string) => void;
  /** Bulk-rerun selection -- a checkbox on every row, independent of
   * municipality grouping, so a reviewer can pick several documents
   * across different municipalities in one pass. */
  selected: boolean;
  onToggleSelect: (planId: string) => void;
  /** True from the moment "Rerun selected" was clicked for this plan
   * until its garboThreadId actually changes -- see
   * ClimatePipelineTab's rerunningPlanIds. The real pipeline-api/garbo
   * job can take a few seconds to even get queued, so this is the only
   * way to show "it's running" before any real status exists yet. */
  isRerunning: boolean;
  /** Reload the plan list, e.g. after starting an add-on run. */
  onRefresh: () => void;
}

function StepStatusPill({
  step,
  run,
  isRerun,
  awaitingApproval,
  onClick,
}: {
  step: string;
  run?: PipelineStepRun;
  isRerun?: boolean;
  /** The plan is PENDING_APPROVAL: its municipality is an unconfirmed
   * guess. Shown on a completed extractMunicipality step only, as the
   * shared orange "Awaiting Approval" pill (approve from its dialog). */
  awaitingApproval?: boolean;
  onClick: () => void;
}) {
  const status = toSwimlaneStatus(run?.status);
  const needsApproval =
    awaitingApproval &&
    step === "extractMunicipality" &&
    status === "completed";
  return (
    <StatusPill
      label={step}
      status={needsApproval ? "needs_approval" : status}
      title={
        needsApproval
          ? "Awaiting approval: confirm the municipality in this step"
          : undefined
      }
      isActive={run?.status === "running"}
      jobExists={run !== undefined}
      isRerun={isRerun}
      onClick={onClick}
    />
  );
}

function formatRunLabel(run: PipelineStepRun[]): string {
  // A run's "start" is the earliest step it triggered — the cascade's
  // entry point (webhook, start-commitments, rerun/:step, ...).
  if (run.length === 0) return "Unknown run";
  const earliest = run.reduce((min, r) =>
    new Date(r.startedAt) < new Date(min.startedAt) ? r : min,
  );
  return new Date(earliest.startedAt).toLocaleString();
}

/** Loose match so two ClimatePlan rows for the same municipality group
 * together even before either is approved — approval is what links a
 * plan to a Municipality row by exact name match, so a klimatplan and a
 * companion åtgävdsplan run separately (two climatePlan rows, same
 * underlying municipality) wouldn't share anything to group on yet
 * without this. Mirrors the kommun/stad suffix handling the municipality
 * registry's seed data needed for the same underlying reason. */
function normalizeMunicipalityName(name: string | null): string {
  if (!name) return "";
  return name
    .toLowerCase()
    .trim()
    .replace(/s?\s+(kommun|stad)$/, "");
}

interface MunicipalityGroup {
  key: string;
  displayName: string;
  county: string | null;
  plans: ClimatePipelinePlan[];
}

/** Newest startedAt across every step a plan has ever run, regardless of
 * runId grouping (older rows predate runId and would otherwise be
 * invisible to this) -- null for a plan that's never run at all. Used
 * both to sort the list (most recently active first, so a just-triggered
 * rerun surfaces immediately instead of waiting to be found) and, inside
 * PlanRow, to decide when to clear the optimistic "Rerunning" badge. */
function getLastRanAt(plan: ClimatePipelinePlan): string | null {
  return plan.pipelineSteps.reduce<string | null>(
    (latest, s) =>
      !latest || new Date(s.startedAt) > new Date(latest)
        ? s.startedAt
        : latest,
    null,
  );
}

/** Groups by municipality, then sorts groups by their most recently active
 * plan first -- GET /plans has no explicit orderBy on the backend, so
 * relying on whatever order it happens to return (as this used to) breaks
 * exactly when it matters most: a rerun UPDATEs an existing ClimatePlan
 * row rather than inserting a new one, so it doesn't move at all in
 * whatever default order the DB happens to return. Sorting here by actual
 * activity is what makes a just-triggered rerun actually surface at the
 * top. displayName prefers an approved plan's municipality.name (the
 * canonical, human-confirmed spelling) over a raw extractedMunicipalityName
 * when both exist in the group. */
function groupPlansByMunicipality(
  plans: ClimatePipelinePlan[],
): MunicipalityGroup[] {
  const groups = new Map<string, MunicipalityGroup>();
  for (const plan of plans) {
    const rawName = plan.municipality?.name ?? plan.extractedMunicipalityName;
    // A plan with no name at all yet (extraction still running) gets its
    // own group keyed by id — never merged with anything else by guess.
    const key = normalizeMunicipalityName(rawName) || plan.id;
    const existing = groups.get(key);
    if (existing) {
      existing.plans.push(plan);
      // An approved plan's municipality.name is the canonical,
      // human-confirmed spelling — prefer it over a raw extraction
      // whenever one's available in the group.
      if (plan.municipality?.name)
        existing.displayName = plan.municipality.name;
      if (!existing.county && plan.county) existing.county = plan.county;
    } else {
      groups.set(key, {
        key,
        displayName: rawName ?? plan.url,
        county: plan.county,
        plans: [plan],
      });
    }
  }
  return [...groups.values()].sort((a, b) => {
    const aLatest = a.plans.reduce<string | null>((latest, p) => {
      const ranAt = getLastRanAt(p);
      return !latest || (ranAt && new Date(ranAt) > new Date(latest))
        ? ranAt
        : latest;
    }, null);
    const bLatest = b.plans.reduce<string | null>((latest, p) => {
      const ranAt = getLastRanAt(p);
      return !latest || (ranAt && new Date(ranAt) > new Date(latest))
        ? ranAt
        : latest;
    }, null);
    if (!aLatest && !bLatest) return 0;
    if (!aLatest) return 1;
    if (!bLatest) return -1;
    return new Date(bLatest).getTime() - new Date(aLatest).getTime();
  });
}

function stepsByRun(rows: PipelineStepRun[]): Map<string, PipelineStepRun[]> {
  const map = new Map<string, PipelineStepRun[]>();
  for (const r of rows) map.set(r.step, [r]);
  return map;
}

function PlanRow({
  plan,
  title,
  county,
  onStepClick,
  onPdfJobClick,
  selected,
  onToggleSelect,
  isRerunning,
  onRefresh,
}: PlanRowProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const { jobsByQueue: pdfJobsByQueue } = usePdfParsingJobs(
    plan.garboThreadId,
    { pipelineStarted: plan.pipelineSteps.length > 0 },
  );

  // pipelineSteps is ordered newest-first per step. Group all runs per step
  // so the pill can show the latest status plus an isRerun flag when a step
  // has run more than once.
  const runsByStep = new Map<string, PipelineStepRun[]>();
  for (const s of plan.pipelineSteps) {
    const list = runsByStep.get(s.step) ?? [];
    list.push(s);
    runsByStep.set(s.step, list);
  }

  // Rows sharing a runId were all triggered by the same cascade (a single
  // upload or rerun) — group by that to offer previous runs as their own
  // dimmed sub-sections below, same pattern as jobbstatus's YearRow "Visa
  // fler" expand. Rows from before runId existed have no group and are
  // excluded.
  const byRunId = new Map<string, PipelineStepRun[]>();
  for (const s of plan.pipelineSteps) {
    if (!s.runId) continue;
    const list = byRunId.get(s.runId) ?? [];
    list.push(s);
    byRunId.set(s.runId, list);
  }
  const runsNewestFirst = [...byRunId.entries()].sort(
    ([, a], [, b]) =>
      new Date(b[0].startedAt).getTime() - new Date(a[0].startedAt).getTime(),
  );
  const previousRuns = runsNewestFirst.slice(1);
  const hasPreviousRuns = previousRuns.length > 0;

  return (
    <div className="bg-gray-04/80 backdrop-blur-sm rounded-[20px] p-4 space-y-3">
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0 flex-1 flex items-center gap-3">
          <input
            type="checkbox"
            checked={selected}
            onChange={() => onToggleSelect(plan.id)}
            className="shrink-0 h-4 w-4 accent-blue-03"
            aria-label={`Select ${title} for bulk rerun`}
          />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              {isRerunning && (
                <span className="shrink-0 inline-flex items-center gap-1 rounded-full border border-blue-03/40 bg-blue-03/10 px-2 py-0.5 text-[11px] font-medium text-blue-03">
                  <RotateCw className="w-3 h-3 animate-spin" />
                  Rerunning — new parse queued
                </span>
              )}
              <h3 className="font-bold text-gray-01 truncate">{title}</h3>
              {county && (
                <span className="shrink-0 inline-flex items-center rounded-full border border-blue-03/30 bg-blue-03/10 px-2 py-0.5 text-[11px] font-medium text-blue-03">
                  {county.replace(" län", "")}
                </span>
              )}
            </div>
            <p className="text-xs text-gray-02 truncate">{plan.url}</p>
            {plan.companionReferenceCount > 0 && (
              <button
                onClick={() => onStepClick(plan, DOCUMENT_REFERENCES_STEP)}
                className="flex items-center gap-1 text-xs text-amber-600 hover:text-amber-700 hover:underline"
                title="This plan says its own measures live in a document we haven't parsed — the extraction may be incomplete."
              >
                <AlertTriangle className="w-3 h-3 shrink-0" />
                Possibly incomplete — {plan.companionReferenceCount} companion
                document
                {plan.companionReferenceCount === 1 ? "" : "s"} not parsed
              </button>
            )}
          </div>
          {hasPreviousRuns && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setIsExpanded((v) => !v)}
              className="h-6 px-2 text-xs text-blue-03 hover:text-blue-04 hover:bg-blue-03/10 shrink-0 w-auto min-w-0"
            >
              {isExpanded ? (
                <>
                  <ChevronsUp className="w-3 h-3 mr-1" />
                  Visa färre
                </>
              ) : (
                <>
                  <ChevronsDown className="w-3 h-3 mr-1" />
                  Visa fler ({previousRuns.length} tidigare)
                </>
              )}
            </Button>
          )}
        </div>
        <div className="flex flex-col items-end gap-0.5 shrink-0">
          {plan.pipelineSteps.some((s) => s.step === "extractCommitments") && (
            <AddMissingCommitmentsButton
              planId={plan.id}
              title={title}
              isRunning={
                runsByStep.get(SUPPLEMENT_STEP)?.[0]?.status === "running"
              }
              onStarted={onRefresh}
            />
          )}
          <span className="text-xs text-gray-02">{plan.status}</span>
          <span
            className="text-[11px] text-gray-02/70"
            title="Most recent pipeline activity across every step"
          >
            {getLastRanAt(plan)
              ? `Last ran ${new Date(getLastRanAt(plan)!).toLocaleString()}`
              : "Never run"}
          </span>
        </div>
      </div>
      {plan.garboThreadId && (
        <div className="flex flex-wrap gap-1.5 pb-2 border-b border-gray-03/50">
          {PDF_PARSING_QUEUES.map((queueId) => {
            const job = pdfJobsByQueue.get(queueId);
            return (
              <StatusPill
                key={queueId}
                label={getQueueDisplayName(queueId)}
                status={job ? derivePdfJobStatus(job) : "waiting"}
                isActive={
                  job ? derivePdfJobStatus(job) === "processing" : false
                }
                jobExists={job !== undefined}
                onClick={() =>
                  job && onPdfJobClick(toQueueJobPlaceholder(job), plan.id)
                }
              />
            );
          })}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-1.5">
        {commitmentStepsFor(plan.pipelineSteps).map((step) => (
          <StepStatusPill
            key={step}
            step={step}
            run={runsByStep.get(step)?.[0]}
            isRerun={(runsByStep.get(step)?.length ?? 0) > 1}
            awaitingApproval={plan.status === "PENDING_APPROVAL"}
            onClick={() => onStepClick(plan, step)}
          />
        ))}
        {plan.documentReferenceCount > 0 && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onStepClick(plan, DOCUMENT_REFERENCES_STEP)}
            className="h-6 px-2 text-xs text-amber-600 hover:text-amber-700 hover:bg-amber-500/10 shrink-0 w-auto min-w-0"
          >
            <FileText className="w-3 h-3 mr-1" />
            {plan.documentReferenceCount} referenced document
            {plan.documentReferenceCount === 1 ? "" : "s"}
          </Button>
        )}
      </div>
      <div className="flex flex-wrap gap-1.5 pt-2 border-t border-gray-03/50">
        {MEASURE_STEPS.map((step) => (
          <StepStatusPill
            key={step}
            step={step}
            run={runsByStep.get(step)?.[0]}
            isRerun={(runsByStep.get(step)?.length ?? 0) > 1}
            awaitingApproval={plan.status === "PENDING_APPROVAL"}
            onClick={() => onStepClick(plan, step)}
          />
        ))}
      </div>

      {isExpanded && hasPreviousRuns && (
        <div className="border-t border-gray-03 bg-gray-04/30 -mx-4 -mb-4 px-4 pb-4 pt-3 space-y-3 rounded-b-[20px]">
          <p className="text-xs text-gray-02 font-medium">
            Tidigare körningar:
          </p>
          {previousRuns.map(([runId, rows]) => {
            const runStepMap = stepsByRun(rows);
            return (
              <div
                key={runId}
                className="border-t border-gray-03/50 pt-3 space-y-2"
              >
                <div className="flex items-center gap-3">
                  <span className="text-xs text-gray-02">Tidigare körning</span>
                  <span className="text-xs text-gray-02 font-mono bg-gray-04 px-1.5 py-0.5 rounded">
                    {runId.slice(0, 8)}
                  </span>
                  <span className="text-xs text-gray-02">
                    {formatRunLabel(rows)}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5 p-3 bg-gray-05/50 opacity-75 rounded-lg">
                  {[...commitmentStepsFor(rows), ...MEASURE_STEPS].map(
                    (step) => (
                      <StepStatusPill
                        key={step}
                        step={step}
                        run={runStepMap.get(step)?.[0]}
                        onClick={() => onStepClick(plan, step, runId)}
                      />
                    ),
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function ClimatePipelineTab() {
  const { t } = useI18n();
  const [searchParams, setSearchParams] = useSearchParams();
  const { plans, isLoading, error, refresh } = useClimatePipelinePlans();
  // Looked up live from `plans` (rather than storing the plan object itself)
  // so an already-open dialog picks up polling/rerun updates instead of
  // showing whatever pipelineSteps looked like at the moment it was opened.
  const [dialogPlanId, setDialogPlanId] = useState<string | null>(null);
  const [dialogStep, setDialogStep] = useState<string | null>(null);
  const [dialogRunId, setDialogRunId] = useState<string | null>(null);
  const dialogPlan = plans.find((p) => p.id === dialogPlanId) ?? null;

  // Separate dialog for PDF-parsing pills — these are raw garbo BullMQ jobs,
  // not climate-plans-pipeline's own PipelineStepRun rows, so they reuse
  // jobbstatus's JobDetailsDialog directly instead of StepResultDialog.
  const [pdfJob, setPdfJob] = useState<QueueJob | null>(null);
  const [pdfJobPlanId, setPdfJobPlanId] = useState<string | null>(null);
  // Only doclingParsePDF recovers images — parsePdf's own dialog has
  // nothing to show here.
  const recoveredImages = useRecoveredImages(
    pdfJob?.queueId === "doclingParsePDF" ? pdfJobPlanId : null,
  );
  const appliedDeepLinkRef = useRef<string | null>(null);

  // Bulk rerun — checkboxes across the whole list, independent of
  // municipality grouping.
  const [selectedPlanIds, setSelectedPlanIds] = useState<Set<string>>(
    new Set(),
  );
  // planId -> that plan's garboThreadId at the moment rerun was clicked.
  // A real new parse job changes garboThreadId once pipeline-api/garbo
  // actually pick it up (a few seconds, not instant) -- until then there
  // is no real status to show yet, so this is what drives the optimistic
  // "Rerunning" badge. Cleared the moment the live poll shows a
  // different garboThreadId than what's recorded here.
  const [rerunningPlanIds, setRerunningPlanIds] = useState<
    Map<string, string | null>
  >(new Map());
  const [isRerunningSelected, setIsRerunningSelected] = useState(false);

  useEffect(() => {
    if (rerunningPlanIds.size === 0) return;
    setRerunningPlanIds((prev) => {
      let changed = false;
      const next = new Map(prev);
      for (const plan of plans) {
        if (next.has(plan.id) && next.get(plan.id) !== plan.garboThreadId) {
          next.delete(plan.id);
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [plans, rerunningPlanIds.size]);

  const toggleSelectPlan = (planId: string) => {
    setSelectedPlanIds((prev) => {
      const next = new Set(prev);
      if (next.has(planId)) next.delete(planId);
      else next.add(planId);
      return next;
    });
  };

  const handleRerunSelected = async () => {
    const targets = plans.filter((p) => selectedPlanIds.has(p.id));
    if (targets.length === 0) return;
    setIsRerunningSelected(true);
    try {
      await createJobsFromUrls({
        urls: targets.map((p) => p.url),
        callbackUrl: getClimatePlansPipelineWebhookUrl(),
        reportTypeSlug: CLIMATE_PLANS_PIPELINE_REPORT_TYPE_SLUG,
        readImages: true,
        forceRedescribeImages: true,
      });
      setRerunningPlanIds((prev) => {
        const next = new Map(prev);
        for (const p of targets) next.set(p.id, p.garboThreadId);
        return next;
      });
      setSelectedPlanIds(new Set());
      toast.success(
        `Rerun queued for ${targets.length} plan${targets.length === 1 ? "" : "s"} — new PDF parse, new indexing, everything.`,
      );
      refresh();
    } catch (err) {
      toast.error(
        `Failed to queue rerun: ${err instanceof Error ? err.message : "Unknown error"}`,
      );
    } finally {
      setIsRerunningSelected(false);
    }
  };

  // Apply ?planId=&step= once per deep-link value. Do not re-apply on every
  // plans poll (5s), or the open dialog gets yanked back to the URL step.
  useEffect(() => {
    const planId = searchParams.get("planId");
    const step = searchParams.get("step");
    if (!planId || !step) {
      appliedDeepLinkRef.current = null;
      return;
    }
    const key = `${planId}::${step}`;
    if (appliedDeepLinkRef.current === key) return;
    if (plans.length === 0) return;
    if (!plans.some((p) => p.id === planId)) return;
    appliedDeepLinkRef.current = key;
    setDialogPlanId(planId);
    setDialogStep(step);
    setDialogRunId(null);
  }, [searchParams, plans]);

  const clearDeepLinkParams = () => {
    if (!searchParams.has("planId") && !searchParams.has("step")) return;
    const next = new URLSearchParams(searchParams);
    next.delete("planId");
    next.delete("step");
    setSearchParams(next, { replace: true });
    appliedDeepLinkRef.current = null;
  };

  const handleStepClick = (
    plan: ClimatePipelinePlan,
    step: string,
    runId?: string,
  ) => {
    setDialogPlanId(plan.id);
    setDialogStep(step);
    setDialogRunId(runId ?? null);
    clearDeepLinkParams();
  };

  return (
    <div className="bg-gray-04/80 backdrop-blur-sm rounded-lg p-6 flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-semibold text-gray-01">
            {t("climatePipeline.title")}
          </h2>
          <p className="text-sm text-gray-02 mt-1">
            {t("climatePipeline.subtitle")}
          </p>
        </div>
        <div className="flex items-center gap-3">
          {selectedPlanIds.size > 0 && (
            <Button
              size="sm"
              onClick={handleRerunSelected}
              disabled={isRerunningSelected}
              title="Rerun from scratch: new PDF parse, new indexing, everything — same as pasting these URLs into the upload tab"
            >
              <RotateCw
                className={`w-4 h-4 mr-2 ${isRerunningSelected ? "animate-spin" : ""}`}
              />
              Rerun selected ({selectedPlanIds.size})
            </Button>
          )}
          <ReviewingAsField />
          <button
            onClick={refresh}
            className="p-2 rounded-full hover:bg-gray-03/40 text-gray-02"
            aria-label={t("climatePipeline.refresh")}
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center p-8">
          <Loader2 className="w-8 h-8 text-blue-03 animate-spin" />
        </div>
      ) : error && plans.length === 0 ? (
        <p className="text-red-03 text-sm">
          {t("climatePipeline.error", { error })}
        </p>
      ) : plans.length === 0 ? (
        <p className="text-gray-02 text-sm">{t("climatePipeline.empty")}</p>
      ) : (
        <div className="space-y-3">
          {/* A poll failure while we still have a last-known-good payload
              shouldn't blank the swimlane — just flag it non-blockingly.
              With a 5s poll interval, a transient network blip would
              otherwise hide working data on every hiccup. */}
          {error && (
            <p className="text-orange-03 text-xs">
              {t("climatePipeline.pollError", { error })}
            </p>
          )}
          {groupPlansByMunicipality(plans).map((group) =>
            group.plans.length > 1 ? (
              // A plain text label above a run of cards reads as applying to
              // everything below it, not just this group's own two or three —
              // a visible border makes the boundary unambiguous instead of
              // relying on spacing alone to separate it from the next
              // (ungrouped, single-document) municipality right after it.
              <div
                key={group.key}
                className="rounded-[24px] border border-blue-03/30 bg-blue-03/5 p-3 space-y-2"
              >
                <h2 className="text-sm font-semibold text-gray-01 px-1 flex items-center gap-2">
                  {group.displayName}
                  {group.county && (
                    <span className="shrink-0 inline-flex items-center rounded-full border border-blue-03/30 bg-blue-03/10 px-2 py-0.5 text-[11px] font-medium text-blue-03">
                      {group.county.replace(" län", "")}
                    </span>
                  )}
                </h2>
                {group.plans.map((plan) => (
                  <PlanRow
                    key={plan.id}
                    plan={plan}
                    title={plan.documentTitle ?? "Untitled document"}
                    onStepClick={handleStepClick}
                    onPdfJobClick={(job, planId) => {
                      setPdfJob(job);
                      setPdfJobPlanId(planId);
                    }}
                    selected={selectedPlanIds.has(plan.id)}
                    onToggleSelect={toggleSelectPlan}
                    isRerunning={rerunningPlanIds.has(plan.id)}
                    onRefresh={refresh}
                  />
                ))}
              </div>
            ) : (
              <PlanRow
                key={group.plans[0].id}
                plan={group.plans[0]}
                title={group.displayName}
                county={group.county}
                onStepClick={handleStepClick}
                onPdfJobClick={(job, planId) => {
                  setPdfJob(job);
                  setPdfJobPlanId(planId);
                }}
                selected={selectedPlanIds.has(group.plans[0].id)}
                onToggleSelect={toggleSelectPlan}
                isRerunning={rerunningPlanIds.has(group.plans[0].id)}
                onRefresh={refresh}
              />
            ),
          )}
        </div>
      )}

      <StepResultDialog
        plan={dialogPlan}
        step={dialogStep}
        runId={dialogRunId}
        open={dialogPlan !== null && dialogStep !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDialogPlanId(null);
            setDialogStep(null);
            setDialogRunId(null);
            clearDeepLinkParams();
          }
        }}
        onRerun={refresh}
        adjacentSteps={
          dialogPlan && dialogStep
            ? adjacentDetailSteps(dialogPlan, dialogStep)
            : undefined
        }
        onNavigateStep={(nextStep) => {
          setDialogStep(nextStep);
          // Always show the latest run for the target worker — previous-run
          // context is step-specific and shouldn't follow across arrows.
          setDialogRunId(null);
          clearDeepLinkParams();
        }}
      />

      <JobDetailsDialog
        job={pdfJob}
        isOpen={pdfJob !== null}
        onOpenChange={(open) => {
          if (!open) {
            setPdfJob(null);
            setPdfJobPlanId(null);
          }
        }}
      >
        <RecoveredImagesGallery images={recoveredImages} />
      </JobDetailsDialog>
    </div>
  );
}
