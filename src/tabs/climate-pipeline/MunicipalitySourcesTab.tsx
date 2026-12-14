import { Fragment, useEffect, useState } from "react";
import {
  Loader2,
  Play,
  Plus,
  RefreshCw,
  ExternalLink,
  FileText,
  Pencil,
  Check,
  X,
  HelpCircle,
  ChevronRight,
  ChevronDown,
  Search,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/ui/button";
import { Modal } from "@/ui/modal";
import { cn } from "@/lib/utils";
import {
  DataTableShell,
  DataTable,
  DataTableHead,
  DataTableBody,
} from "@/ui/data-table";
import { useI18n } from "@/contexts/I18nContext";
import { useAuth } from "@/hooks/useAuth";
import { getClimatePlansPipelineApiUrl } from "@/config/api-env";
import {
  useMunicipalitySources,
  updateMunicipalitySource,
  createMunicipalitySource,
  runMunicipalitySource,
  runMunicipalityRegion,
  markMunicipalitySourceRun,
  lastRunTime,
  type MunicipalitySource,
  type MunicipalitySourceEdit,
  type MunicipalitySourceRunState,
} from "@/tabs/climate-pipeline/hooks/useMunicipalitySources";
import {
  currentPlanRows,
  earlierPlanIds,
  groupRegistryRows,
} from "@/tabs/climate-pipeline/lib/registry-groups";

// Run states "Needs attention" covers: has a url but hasn't produced a
// finished run -- never started, couldn't start, started but no plan
// arrived, or a step failed. Rows under "Earlier plans" are left out (see
// earlierPlanIds).
const ATTENTION_STATES: MunicipalitySourceRunState[] = [
  "not_run",
  "start_failed",
  "started_no_plan",
  "failed",
  "incomplete",
];
const RUN_STATE_FILTERS: MunicipalitySourceRunState[] = [
  "not_run",
  "start_failed",
  "started_no_plan",
  "running",
  "failed",
  "incomplete",
  "done",
];
const RUN_STATE_BADGE: Partial<Record<MunicipalitySourceRunState, string>> = {
  not_run: "border-gray-03 bg-gray-04/40 text-gray-02",
  start_failed: "border-orange-03/40 bg-orange-03/10 text-orange-03",
  started_no_plan: "border-orange-03/40 bg-orange-03/10 text-orange-03",
  running: "border-blue-03/40 bg-blue-03/10 text-blue-03",
  failed: "border-orange-03/40 bg-orange-03/10 text-orange-03",
  incomplete: "border-orange-03/40 bg-orange-03/10 text-orange-03",
  done: "border-green-03/40 bg-green-03/10 text-green-03",
};

// Stable regardless of what's currently loaded/filtered, so the dropdown
// always offers every county — including ones with zero rows matching
// the current filter, same reasoning as the swimlane-shows-all-steps
// pattern elsewhere in this app.
const COUNTIES = [
  "Blekinge län",
  "Dalarnas län",
  "Gotlands län",
  "Gävleborgs län",
  "Hallands län",
  "Jämtlands län",
  "Jönköpings län",
  "Kalmar län",
  "Kronobergs län",
  "Norrbottens län",
  "Skåne län",
  "Stockholms län",
  "Södermanlands län",
  "Uppsala län",
  "Värmlands län",
  "Västerbottens län",
  "Västernorrlands län",
  "Västmanlands län",
  "Västra Götalands län",
  "Örebro län",
  "Östergötlands län",
];

/** Plain text + a pencil by default — click either to switch to an actual
 * input/textarea, auto-focused; saves and reverts to plain text on blur,
 * only writing if the value actually changed. Much less visually noisy
 * across ~290 rows than always-on input boxes, same "click to reveal the
 * real control" idea as JsonPreviewCell elsewhere in this app. multiline
 * wraps (break-words, or break-all for url — a url is one long unbroken
 * "word" with no spaces, so ordinary word-wrap has nowhere to break). */
function EditableCell({
  value,
  onSave,
  placeholder,
  type = "text",
  multiline = false,
  breakAll = false,
  className = "",
}: {
  value: string;
  onSave: (next: string) => Promise<void>;
  placeholder?: string;
  type?: "text" | "number";
  multiline?: boolean;
  breakAll?: boolean;
  className?: string;
}) {
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const [isSaving, setIsSaving] = useState(false);

  const startEditing = () => {
    setDraft(value);
    setIsEditing(true);
  };

  const commit = async () => {
    setIsEditing(false);
    if (draft === value) return;
    setIsSaving(true);
    try {
      await onSave(draft);
    } catch (err) {
      setDraft(value);
      toast.error(err instanceof Error ? err.message : "Failed to save");
    } finally {
      setIsSaving(false);
    }
  };

  if (!isEditing) {
    return (
      <button
        type="button"
        onClick={startEditing}
        disabled={isSaving}
        className={cn(
          "group flex w-full min-w-0 items-start gap-1.5 rounded-md px-1.5 py-1 text-left",
          "hover:bg-gray-04/60",
          className,
        )}
      >
        <span
          className={cn(
            "min-w-0 flex-1 text-sm",
            value ? "text-gray-01" : "text-gray-02 italic",
            breakAll ? "break-all" : "break-words",
            // Numbers (year) must stay fully visible; truncate turns "2024" into "20…".
            !multiline && type !== "number" && "truncate",
          )}
        >
          {value || placeholder}
        </span>
        {isSaving ? (
          <Loader2 className="h-3 w-3 shrink-0 animate-spin text-gray-02 mt-0.5" />
        ) : (
          <Pencil className="h-3 w-3 shrink-0 text-gray-02 opacity-0 group-hover:opacity-100 mt-0.5" />
        )}
      </button>
    );
  }

  const sharedClassName = cn(
    "w-full min-w-0 rounded-md border border-blue-03 bg-gray-04/40 px-2.5 py-2 text-sm text-gray-01",
    "focus:outline-none",
    className,
  );

  return multiline ? (
    <textarea
      autoFocus
      value={draft}
      placeholder={placeholder}
      rows={3}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          setDraft(value);
          setIsEditing(false);
        }
      }}
      className={cn(
        sharedClassName,
        "resize-none h-24",
        breakAll ? "break-all" : "break-words",
      )}
    />
  ) : (
    <input
      autoFocus
      type={type}
      value={draft}
      placeholder={placeholder}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") commit();
        if (e.key === "Escape") {
          setDraft(value);
          setIsEditing(false);
        }
      }}
      className={cn(sharedClassName, "h-9")}
    />
  );
}

// The seed's badge only shows once a newer plan has taken the municipality's
// own line (see RowVariant) -- on that line it's simply the municipality's plan.
const SOURCE_BADGE: Record<
  MunicipalitySource["source"],
  { labelKey: string; className: string; hintKey?: string } | null
> = {
  seed: {
    labelKey: "municipalitySources.sourceSeed",
    className: "border-blue-03/40 bg-blue-03/10 text-blue-03",
    hintKey: "municipalitySources.sourceSeedHint",
  },
  companion: {
    labelKey: "municipalitySources.sourceCompanion",
    className: "border-purple-03/40 bg-purple-03/10 text-purple-03",
    hintKey: "municipalitySources.sourceCompanionHint",
  },
  manual: {
    labelKey: "municipalitySources.sourceManual",
    className: "border-gray-03 bg-gray-03/40 text-gray-02",
    hintKey: "municipalitySources.sourceManualHint",
  },
};

/** "head": the municipality's own line -- its current plan (see
 * groupRegistryRows). "child": a document shown indented under it.
 * "earlier": an older plan the head replaced, under "Earlier plans". */
type RowVariant = "head" | "child" | "earlier";

function MunicipalityRow({
  source,
  variant,
  isWebsitePlan = false,
  onAddDocument,
  onChanged,
}: {
  source: MunicipalitySource;
  variant: RowVariant;
  /** The row Klimatkollen's website shows for the municipality. */
  isWebsitePlan?: boolean;
  /** Head only: opens "Add document" for this municipality. */
  onAddDocument?: () => void;
  onChanged: (next: MunicipalitySource) => void;
}) {
  const { t } = useI18n();
  const [isRunning, setIsRunning] = useState(false);
  const hasPlan = Boolean(source.url);
  const isHead = variant === "head";
  // On the head line a seed is just "the municipality's plan" -- no badge.
  const badge =
    isHead && source.source === "seed" ? null : SOURCE_BADGE[source.source];

  const save = async (edit: MunicipalitySourceEdit) => {
    const updated = await updateMunicipalitySource(source.id, edit);
    onChanged(updated);
  };

  // Plan <-> companion, e.g. for an upload that went in as the wrong type.
  // A companion needs a title (it's what tells it apart from the plan), so
  // an untitled row asks for one first.
  const changeType = async (next: "manual" | "companion") => {
    let documentTitle: string | undefined;
    if (next === "companion" && !source.documentTitle?.trim()) {
      const typed = window.prompt(
        t("municipalitySources.sourceTypeNeedsTitle"),
      );
      if (!typed?.trim()) return;
      documentTitle = typed.trim();
    }
    try {
      await save({ source: next, ...(documentTitle ? { documentTitle } : {}) });
    } catch (err) {
      const raw = err instanceof Error ? err.message : "";
      let message = raw;
      try {
        message = (JSON.parse(raw) as { error?: string }).error ?? raw;
      } catch {
        // Not JSON: show as is.
      }
      toast.error(
        `${t("municipalitySources.sourceTypeError")}${message ? `: ${message}` : ""}`,
      );
    }
  };

  const handleRun = async () => {
    if (!source.url) return;
    setIsRunning(true);
    try {
      await runMunicipalitySource(source.id, source.url, {
        pdfCacheUrl: source.pdfCacheUrl,
        sha256: source.sha256,
      });
      toast.success(
        `Started pipeline for ${source.municipality}${source.documentTitle ? ` (${source.documentTitle})` : ""}`,
      );
      onChanged({
        ...source,
        lastRunAt: new Date().toISOString(),
        lastRunStatus: "started",
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to start run");
    } finally {
      setIsRunning(false);
    }
  };

  // Manual correction for when the real trigger and the bookkeeping call
  // that records it disagree with what's shown — e.g. a run genuinely
  // started but the bookkeeping call itself failed separately. Rare by
  // design (runMunicipalitySource/runMunicipalityRegion already report the
  // real outcome), kept as a deliberate fallback rather than removed.
  const handleMarkRun = async (status: "started" | "failed") => {
    try {
      const updated = await markMunicipalitySourceRun(source.id, status);
      onChanged(updated);
      toast.success(
        `Marked ${source.municipality}${source.documentTitle ? ` (${source.documentTitle})` : ""} as ${status}`,
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update");
    }
  };

  return (
    <tr
      className={cn(
        "border-l-2",
        hasPlan ? "border-l-green-03/50" : "border-l-orange-03/40",
        variant === "earlier" && "opacity-70",
      )}
    >
      <td className="px-3 py-2 text-sm text-gray-01 align-top whitespace-nowrap">
        {isHead ? (
          <span className="flex items-center gap-2">
            <span
              className={cn(
                "h-1.5 w-1.5 shrink-0 rounded-full",
                hasPlan ? "bg-green-03" : "bg-orange-03",
              )}
              title={hasPlan ? "Plan found" : "No plan found yet"}
            />
            {source.municipality}
            {onAddDocument && (
              <button
                type="button"
                onClick={onAddDocument}
                className="text-gray-02/60 hover:text-blue-03"
                title={t("municipalitySources.addDocumentFor", {
                  municipality: source.municipality,
                })}
                aria-label={t("municipalitySources.addDocumentFor", {
                  municipality: source.municipality,
                })}
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            )}
          </span>
        ) : (
          <span
            className={cn(
              "flex items-center gap-1.5",
              variant === "earlier" ? "pl-7" : "pl-3.5",
            )}
          >
            <span className="text-gray-03">↳</span>
            <EditableCell
              value={source.documentTitle ?? ""}
              // A seed row has no title of its own: it's the municipality's
              // original plan, found by auto-discovery.
              placeholder={t(
                source.source === "seed"
                  ? "municipalitySources.originalDocument"
                  : "municipalitySources.untitledDocument",
              )}
              className="text-gray-02"
              onSave={(next) => save({ documentTitle: next || null })}
            />
          </span>
        )}
        {source.source !== "seed" && badge ? (
          <select
            className={cn(
              "ml-1.5 rounded-full border px-1.5 py-0.5 text-[10px] font-medium",
              badge.className,
            )}
            value={source.source}
            title={`${t("municipalitySources.sourceTypeTitle")}${badge.hintKey ? ` · ${t(badge.hintKey)}` : ""}`}
            aria-label={t("municipalitySources.sourceTypeTitle")}
            onChange={(e) =>
              void changeType(e.target.value as "manual" | "companion")
            }
          >
            <option value="manual">
              {t("municipalitySources.sourceManual")}
            </option>
            <option value="companion">
              {t("municipalitySources.sourceCompanion")}
            </option>
          </select>
        ) : (
          badge && (
            <span
              className={cn(
                "ml-1.5 inline-flex items-center rounded-full border px-1.5 py-0.5 text-[10px] font-medium",
                badge.className,
              )}
              title={badge.hintKey ? t(badge.hintKey) : undefined}
            >
              {t(badge.labelKey)}
            </span>
          )
        )}
        {/* Own line under the name (lined up with it, past the status
            dot), so it doesn't widen or wrap the municipality line. */}
        {isWebsitePlan && (
          <div className="mt-1 pl-3">
            <span
              className="inline-flex items-center rounded-full border border-green-03/40 bg-green-03/10 px-1.5 py-0.5 text-[10px] font-medium text-green-03"
              title={t("municipalitySources.onWebsiteHint")}
            >
              {t("municipalitySources.onWebsite")}
            </span>
          </div>
        )}
      </td>
      <td className="px-3 py-2 align-top whitespace-nowrap">
        <span className="inline-flex items-center rounded-full border border-blue-03/30 bg-blue-03/10 px-2 py-0.5 text-[11px] font-medium text-blue-03">
          {source.county.replace(" län", "")}
        </span>
      </td>
      <td className="px-3 py-2 align-top">
        <EditableCell
          value={source.planName ?? ""}
          placeholder="Plan name"
          multiline
          onSave={(next) => save({ planName: next || null })}
        />
      </td>
      <td className="px-3 py-2 align-top">
        <div className="flex items-start gap-1.5">
          <EditableCell
            value={source.url ?? ""}
            placeholder="https://…"
            multiline
            breakAll
            onSave={(next) => save({ url: next.trim() || null })}
          />
          {source.url && (
            <a
              href={source.url}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1.5 shrink-0 text-gray-02 hover:text-blue-03"
              title="Open source"
            >
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
          {(() => {
            const cached =
              source.pdfCacheUrl &&
              (() => {
                try {
                  return (
                    new URL(source.pdfCacheUrl).hostname ===
                    "storage.googleapis.com"
                  );
                } catch {
                  return false;
                }
              })()
                ? source.pdfCacheUrl
                : null;
            if (cached) {
              return (
                <a
                  href={cached}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-1.5 shrink-0 text-blue-03 hover:text-blue-02"
                  title="Open cached PDF"
                >
                  <FileText className="h-3.5 w-3.5" />
                </a>
              );
            }
            if (source.url) {
              return (
                <span
                  className="mt-1.5 shrink-0 text-gray-02/40"
                  title="No cached PDF yet — set after a successful cache-on-save or Run"
                >
                  <FileText className="h-3.5 w-3.5" />
                </span>
              );
            }
            return null;
          })()}
        </div>
      </td>
      <td className="px-3 py-2 align-top text-center">
        <input
          type="checkbox"
          className="accent-blue-03 mt-1.5"
          checked={Boolean(source.websitePrimary)}
          title={t("municipalitySources.websitePrimaryTitle")}
          aria-label={t("municipalitySources.websitePrimaryTitle")}
          onChange={(e) => {
            void save({ websitePrimary: e.target.checked });
          }}
        />
      </td>
      <td className="px-3 py-2 align-top whitespace-nowrap">
        <EditableCell
          value={source.adoptedYear?.toString() ?? ""}
          placeholder="Year"
          type="number"
          className="min-w-[4.5rem]"
          onSave={(next) => save({ adoptedYear: next ? Number(next) : null })}
        />
      </td>
      <td className="px-3 py-2 align-top">
        <EditableCell
          value={source.notes ?? ""}
          placeholder="Notes"
          multiline
          onSave={(next) => save({ notes: next || null })}
        />
      </td>
      <td className="px-3 py-2 text-xs text-gray-02 align-top whitespace-nowrap">
        <span className="flex items-center gap-1.5">
          {(() => {
            const ranAt = lastRunTime(source);
            return ranAt ? new Date(ranAt).toLocaleString() : "—";
          })()}
          {source.runState && RUN_STATE_BADGE[source.runState] ? (
            <span
              className={`inline-flex items-center rounded-full border px-1.5 py-0.5 text-[10px] font-medium ${RUN_STATE_BADGE[source.runState]}`}
              title={t(`municipalitySources.runStateHint.${source.runState}`)}
            >
              {t(`municipalitySources.runState.${source.runState}`)}
            </span>
          ) : (
            !source.runState &&
            source.lastRunStatus === "failed" && (
              <span
                className="inline-flex items-center rounded-full border border-orange-03/40 bg-orange-03/10 px-1.5 py-0.5 text-[10px] font-medium text-orange-03"
                title="A run was attempted but did not take -- not the same as never run"
              >
                failed
              </span>
            )
          )}
          {(source.planMatch === "sha256" || source.planMatch === "name") && (
            <span
              className="inline-flex items-center rounded-full border border-gray-03/40 px-1.5 py-0.5 text-[10px] font-medium text-gray-02"
              title={t(`municipalitySources.planMatchHint.${source.planMatch}`)}
            >
              {t(`municipalitySources.planMatch.${source.planMatch}`)}
            </span>
          )}
        </span>
      </td>
      <td className="px-3 py-2 align-top">
        <div className="flex justify-center items-center gap-1">
          <Button
            type="button"
            variant="outline"
            size="icon"
            disabled={!source.url || isRunning}
            onClick={handleRun}
            title={
              source.url ? "Start the pipeline for this url" : "No url set"
            }
            className={cn(
              source.url &&
                "border-green-03/40 text-green-03 hover:bg-green-03/10 hover:border-green-03",
            )}
          >
            {isRunning ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Play className="h-3.5 w-3.5" />
            )}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => void handleMarkRun("started")}
            title="Manually mark as run now (the real run already started but wasn't recorded)"
            className="h-7 w-7 text-gray-02/60 hover:text-green-03"
          >
            <Check className="h-3.5 w-3.5" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => void handleMarkRun("failed")}
            title="Manually mark the last run attempt as failed"
            className="h-7 w-7 text-gray-02/60 hover:text-orange-03"
          >
            <X className="h-3.5 w-3.5" />
          </Button>
        </div>
      </td>
    </tr>
  );
}

type NewDocumentKind = "plan" | "companion";

const inputClass =
  "mt-1 w-full h-9 rounded-md border border-gray-03 bg-gray-04/40 px-2.5 text-sm text-gray-01 focus:outline-none focus:border-blue-03 disabled:opacity-70";

/** Every registry row, for the municipality dropdown and each
 * municipality's current plan. Fetched when the modal opens rather than
 * taken from the tab, whose list only holds the selected county. */
function useAllRegistryRows(open: boolean) {
  const [rows, setRows] = useState<MunicipalitySource[] | null>(null);
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    fetch(`${getClimatePlansPipelineApiUrl()}/municipality-sources`)
      .then((res) => {
        if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
        return res.json() as Promise<MunicipalitySource[]>;
      })
      .then((all) => {
        if (!cancelled) setRows(all);
      })
      .catch(() => {
        if (!cancelled) setRows([]);
      });
    return () => {
      cancelled = true;
    };
  }, [open]);
  return rows;
}

/** "Add document": a plan (a newer or older version of the municipality's
 * plan) or a companion document (an attachment to the plan, such as a
 * handlingsplan). `municipality` set = opened from that municipality's
 * row, so the dropdown is fixed to it.
 *
 * A plan needs a url and a year: the newest year with a url becomes the
 * website plan (see groupRegistryRows), an older one goes under "Earlier
 * plans". Both keep their own pipeline data. */
function AddDocumentModal({
  open,
  onOpenChange,
  onCreated,
  municipality: fixedMunicipality = null,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (created: MunicipalitySource) => void;
  municipality?: string | null;
}) {
  const { t } = useI18n();
  const allRows = useAllRegistryRows(open);
  const [municipality, setMunicipality] = useState("");
  const [kind, setKind] = useState<NewDocumentKind>("plan");
  const [documentTitle, setDocumentTitle] = useState("");
  const [url, setUrl] = useState("");
  const [adoptedYear, setAdoptedYear] = useState("");
  const [runNow, setRunNow] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Start from a clean form every time the modal opens.
  useEffect(() => {
    if (!open) return;
    setMunicipality(fixedMunicipality ?? "");
    setKind("plan");
    setDocumentTitle("");
    setUrl("");
    setAdoptedYear("");
    setRunNow(false);
  }, [open, fixedMunicipality]);

  const groups = allRows ? groupRegistryRows(allRows) : [];
  const municipalities = groups
    .map((g) => g.municipality)
    .sort((a, b) => a.localeCompare(b, "sv"));
  const currentPlan =
    groups.find((g) => g.municipality === municipality)?.head ?? null;

  const isPlan = kind === "plan";
  const yearTrimmed = adoptedYear.trim();
  const yearNum = yearTrimmed ? Number(yearTrimmed) : null;
  const yearValid = yearNum != null && Number.isFinite(yearNum);
  const canSubmit =
    Boolean(municipality && documentTitle.trim()) &&
    (!isPlan || (Boolean(url.trim()) && yearValid)) &&
    !isSaving;

  const handleSubmit = async () => {
    if (!canSubmit) return;
    setIsSaving(true);
    try {
      const title = documentTitle.trim();
      const createdRow = await createMunicipalitySource({
        municipality,
        documentTitle: title,
        url: url.trim() || null,
        adoptedYear: yearValid ? yearNum : null,
        source: isPlan ? "manual" : "companion",
        // A plan can take over the municipality's line, whose "Plan name"
        // column is the only place its own title shows.
        planName: title,
      });
      toast.success(
        t("municipalitySources.addSuccess", {
          documentTitle: title,
          municipality,
        }),
      );
      let row = createdRow;
      if (runNow && createdRow.url) {
        try {
          await runMunicipalitySource(createdRow.id, createdRow.url, {
            pdfCacheUrl: createdRow.pdfCacheUrl,
            sha256: createdRow.sha256,
          });
          toast.success(
            `Started pipeline for ${createdRow.municipality} (${title})`,
          );
          row = {
            ...createdRow,
            lastRunAt: new Date().toISOString(),
            lastRunStatus: "started",
          };
        } catch (err) {
          toast.error(
            `Added, but the run didn't start: ${err instanceof Error ? err.message : "unknown error"}. Use the row's Run button.`,
          );
        }
      }
      onCreated(row);
      onOpenChange(false);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : t("municipalitySources.addError"),
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      size="xl"
      title={
        fixedMunicipality
          ? t("municipalitySources.addModalTitleFor", {
              municipality: fixedMunicipality,
            })
          : t("municipalitySources.addModalTitle")
      }
      description={t("municipalitySources.addModalDescription")}
    >
      <div className="space-y-3 mt-2">
        <label className="block text-sm">
          <span className="text-gray-02">
            {t("municipalitySources.addFieldMunicipality")}
          </span>
          <select
            autoFocus={!fixedMunicipality}
            disabled={Boolean(fixedMunicipality) || allRows == null}
            value={municipality}
            onChange={(e) => setMunicipality(e.target.value)}
            className={inputClass}
          >
            {fixedMunicipality ? (
              <option value={fixedMunicipality}>{fixedMunicipality}</option>
            ) : (
              <>
                <option value="">
                  {allRows == null
                    ? t("municipalitySources.addMunicipalitiesLoading")
                    : t("municipalitySources.addFieldMunicipalityPick")}
                </option>
                {municipalities.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </>
            )}
          </select>
        </label>
        <label className="block text-sm">
          <span className="text-gray-02">
            {t("municipalitySources.addFieldKind")}
          </span>
          <select
            value={kind}
            onChange={(e) => setKind(e.target.value as NewDocumentKind)}
            className={inputClass}
          >
            <option value="plan">{t("municipalitySources.addKindPlan")}</option>
            <option value="companion">
              {t("municipalitySources.addKindCompanion")}
            </option>
          </select>
          <span className="block text-xs text-gray-02/80 mt-1">
            {isPlan
              ? t("municipalitySources.addKindPlanHint", {
                  year: currentPlan?.adoptedYear ?? "—",
                })
              : t("municipalitySources.addKindCompanionHint")}
          </span>
        </label>
        <label className="block text-sm">
          <span className="text-gray-02">
            {t("municipalitySources.addFieldDocumentTitle")}
          </span>
          <input
            autoFocus={Boolean(fixedMunicipality)}
            value={documentTitle}
            onChange={(e) => setDocumentTitle(e.target.value)}
            placeholder={t(
              isPlan
                ? "municipalitySources.addPlanTitlePlaceholder"
                : "municipalitySources.addFieldDocumentTitlePlaceholder",
            )}
            className={inputClass}
          />
        </label>
        <label className="block text-sm">
          <span className="text-gray-02">
            {t(
              isPlan
                ? "municipalitySources.addFieldUrlRequired"
                : "municipalitySources.addFieldUrl",
            )}
          </span>
          <input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://…"
            className={inputClass}
          />
        </label>
        <label className="block text-sm">
          <span className="text-gray-02">
            {t(
              isPlan
                ? "municipalitySources.addFieldAdoptedYearRequired"
                : "municipalitySources.addFieldAdoptedYear",
            )}
          </span>
          <input
            type="number"
            inputMode="numeric"
            value={adoptedYear}
            onChange={(e) => setAdoptedYear(e.target.value)}
            placeholder={t(
              "municipalitySources.addFieldAdoptedYearPlaceholder",
            )}
            className={inputClass}
          />
        </label>
        <label className="flex items-start gap-2 text-sm text-gray-02">
          <input
            type="checkbox"
            className="accent-green-03 mt-1"
            checked={runNow}
            disabled={!url.trim()}
            onChange={(e) => setRunNow(e.target.checked)}
          />
          <span>
            {t("municipalitySources.addRunNow")}
            <span className="block text-xs text-gray-02/80">
              {t("municipalitySources.addRunNowHint")}
            </span>
          </span>
        </label>
        <div className="flex justify-end gap-2 pt-2">
          <Button
            type="button"
            variant="ghost"
            onClick={() => onOpenChange(false)}
          >
            {t("municipalitySources.addCancel")}
          </Button>
          <Button
            type="button"
            disabled={!canSubmit}
            onClick={() => void handleSubmit()}
          >
            {isSaving && (
              <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
            )}
            {t("municipalitySources.addSubmit")}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

function WebsiteInstructionsModal({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useI18n();
  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      size="lg"
      title={t("municipalitySources.instructionsTitle")}
      footer={
        <Button type="button" onClick={() => onOpenChange(false)}>
          {t("municipalitySources.instructionsClose")}
        </Button>
      }
    >
      <div className="space-y-4 text-sm text-gray-01">
        <p className="text-gray-02">
          {t("municipalitySources.instructionsIntro")}
        </p>
        <p className="text-gray-02">
          {t("municipalitySources.instructionsWebsiteVsPipeline")}
        </p>
        <div>
          <h3 className="font-medium text-gray-01 mb-1.5">
            {t("municipalitySources.instructionsOrderTitle")}
          </h3>
          <ol className="list-none space-y-1 text-gray-02">
            <li>{t("municipalitySources.instructionsOrder1")}</li>
            <li>{t("municipalitySources.instructionsOrder2")}</li>
            <li>{t("municipalitySources.instructionsOrder3")}</li>
            <li>{t("municipalitySources.instructionsOrder4")}</li>
          </ol>
        </div>
        <div>
          <h3 className="font-medium text-gray-01 mb-1.5">
            {t("municipalitySources.instructionsTipsTitle")}
          </h3>
          <ul className="list-disc pl-5 space-y-1 text-gray-02">
            <li>{t("municipalitySources.instructionsTip1")}</li>
            <li>{t("municipalitySources.instructionsTip2")}</li>
            <li>{t("municipalitySources.instructionsTip3")}</li>
            <li>{t("municipalitySources.instructionsTip4")}</li>
          </ul>
        </div>
      </div>
    </Modal>
  );
}

export function MunicipalitySourcesTab() {
  const { t } = useI18n();
  const [county, setCounty] = useState("");
  const { sources, isLoading, error, refresh } = useMunicipalitySources(county);
  const [overrides, setOverrides] = useState<Map<string, MunicipalitySource>>(
    new Map(),
  );
  const [created, setCreated] = useState<MunicipalitySource[]>([]);
  const [needsUrlOnly, setNeedsUrlOnly] = useState(false);
  // "" = all, "attention" = ATTENTION_STATES, else one run state.
  const [search, setSearch] = useState("");
  const [runStateFilter, setRunStateFilter] = useState<
    "" | "attention" | MunicipalitySourceRunState
  >("");
  // A stable set of ids, not a live re-check against current url/source —
  // filling in a row's url while this filter is on would otherwise yank
  // the row out of the list mid-edit, which reads as the edit having
  // failed. Recomputed when the filter is turned on, or when `sources`
  // itself changes (a real refetch — county switch, explicit refresh),
  // but not on every inline edit (those only touch `overrides`).
  const [needsUrlSnapshot, setNeedsUrlSnapshot] = useState<Set<string> | null>(
    null,
  );
  const [isRunningRegion, setIsRunningRegion] = useState(false);
  const [isAddOpen, setIsAddOpen] = useState(false);
  // Set while "Add document" is open from a municipality's own row.
  const [addFor, setAddFor] = useState<string | null>(null);
  // Municipalities whose "Earlier plans" are expanded.
  const [expandedEarlier, setExpandedEarlier] = useState<Set<string>>(
    new Set(),
  );
  const [isInstructionsOpen, setIsInstructionsOpen] = useState(false);
  // Saving a document needs a login, so the form only opens for a
  // logged-in user; anyone else is sent to log in first (and comes back
  // here), instead of filling in the form and failing on save.
  const { isAuthenticated, login } = useAuth();
  const openAddDocument = (municipality: string | null) => {
    if (!isAuthenticated) {
      login();
      return;
    }
    if (municipality) setAddFor(municipality);
    else setIsAddOpen(true);
  };

  const needsUrl = (r: MunicipalitySource) => r.source !== "seed" && !r.url;

  useEffect(() => {
    if (!needsUrlOnly) {
      setNeedsUrlSnapshot(null);
      return;
    }
    setNeedsUrlSnapshot(new Set(sources.filter(needsUrl).map((r) => r.id)));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentionally
    // not depending on `needsUrl` (a fresh function every render) or
    // `overrides`/`created` — see the state comment above.
  }, [needsUrlOnly, sources]);

  const merged = [
    ...sources,
    ...created.filter((c) => !sources.some((s) => s.id === c.id)),
  ];
  const allRows = merged.map((s) => overrides.get(s.id) ?? s);
  let rows = allRows;
  const searchTerm = search.trim().toLocaleLowerCase("sv");
  if (searchTerm) {
    rows = rows.filter((r) =>
      r.municipality.toLocaleLowerCase("sv").includes(searchTerm),
    );
  }
  if (needsUrlSnapshot) {
    rows = rows.filter((r) => needsUrlSnapshot.has(r.id));
  }
  if (runStateFilter) {
    // An earlier plan (replaced by a newer one) needs no attention even
    // when its run is missing or its link has died since.
    const earlier =
      runStateFilter === "attention" ? earlierPlanIds(allRows) : null;
    rows = rows.filter((r) =>
      runStateFilter === "attention"
        ? !!r.runState &&
          ATTENTION_STATES.includes(r.runState) &&
          !earlier!.has(r.id)
        : r.runState === runStateFilter,
    );
  }
  const foundCount = rows.filter((r) => r.url).length;
  // One current plan per municipality (its website plan -- a newer version
  // instead of the original it replaced). A plain "run this region" runs
  // only these; companion documents and earlier plans are a separate,
  // explicit choice (see the two buttons below).
  const currentPlans = currentPlanRows(rows);
  const currentPlanIds = new Set(currentPlans.map((r) => r.id));
  const primaryFoundCount = currentPlans.length;
  const groups = groupRegistryRows(rows, allRows);
  // "On the website" only says something when the municipality has more
  // than one document to choose between; with a single row it would sit
  // on nearly every line.
  const rowCountByMunicipality = new Map<string, number>();
  for (const r of allRows) {
    rowCountByMunicipality.set(
      r.municipality,
      (rowCountByMunicipality.get(r.municipality) ?? 0) + 1,
    );
  }
  // Matches the snapshot while the filter is on, so the count next to the
  // checkbox never disagrees with how many rows are actually showing —
  // live otherwise, so toggling it on reflects the true current count.
  const needsUrlCount = needsUrlSnapshot
    ? needsUrlSnapshot.size
    : merged.filter(needsUrl).length;

  const handleChanged = (next: MunicipalitySource) => {
    setOverrides((prev) => {
      const map = new Map(prev);
      map.set(next.id, next);
      // Mirror API: only one websitePrimary per municipality in the UI.
      if (next.websitePrimary) {
        for (const row of merged) {
          if (
            row.municipality === next.municipality &&
            row.id !== next.id &&
            row.websitePrimary
          ) {
            map.set(row.id, { ...row, websitePrimary: false });
          }
        }
      }
      return map;
    });
  };

  // Real cost: one real fetch + extraction per municipality with a url,
  // started all at once — confirm with the actual count first, same
  // reasoning as the single-row run but scaled up. includeCompanions
  // decides the subset: the municipality's own plans only, or those plus
  // any companion/manual documents that also have a url.
  const handleRunRegion = async (includeCompanions: boolean) => {
    const toRun = rows.filter(
      (r) => r.url && (includeCompanions || currentPlanIds.has(r.id)),
    );
    if (!county || toRun.length === 0) return;
    const confirmed = window.confirm(
      `Start the pipeline for ${toRun.length} document(s) with a url in ${county}${includeCompanions ? " (including companion documents)" : ""}? This spends real API tokens — ${toRun.length} real runs, not a test.`,
    );
    if (!confirmed) return;

    setIsRunningRegion(true);
    try {
      const result = await runMunicipalityRegion(
        county,
        toRun.map((r) => ({
          id: r.id,
          url: r.url!,
          pdfCacheUrl: r.pdfCacheUrl,
          sha256: r.sha256,
        })),
      );
      const summary =
        `Started ${result.started.length} run(s) in ${county}` +
        (result.failed.length > 0
          ? ` — ${result.failed.length} failed: ${result.failed.map((f) => f.municipality).join(", ")}`
          : "") +
        (result.skippedNoUrl.length > 0
          ? ` (${result.skippedNoUrl.length} skipped, no url)`
          : "");
      if (result.failed.length > 0) toast.error(summary);
      else toast.success(summary);

      const now = new Date().toISOString();
      setOverrides((prev) => {
        const next = new Map(prev);
        for (const started of result.started) {
          const existing = merged.find((s) => s.id === started.id);
          if (existing)
            next.set(started.id, {
              ...existing,
              lastRunAt: now,
              lastRunStatus: "started",
            });
        }
        for (const failed of result.failed) {
          const existing = merged.find((s) => s.id === failed.id);
          if (existing)
            next.set(failed.id, {
              ...existing,
              lastRunAt: now,
              lastRunStatus: "failed",
            });
        }
        return next;
      });
    } catch (err) {
      // The real trigger (createJobsFromUrls) already succeeded by this
      // point -- only the bookkeeping call itself failed (even after its
      // own retry). Naming every row here, not just a generic message, is
      // what makes the manual "mark as run" action usable: the whole
      // point is recovering from exactly this gap, so losing which rows
      // were affected here would defeat it.
      const names = toRun.map((r) => r.municipality).join(", ");
      toast.error(
        `${toRun.length} run(s) in ${county} likely started, but could not be recorded: ${err instanceof Error ? err.message : "unknown error"}. Affected: ${names}. Use the checkmark button on each row to mark it manually.`,
      );
    } finally {
      setIsRunningRegion(false);
    }
  };

  const toggleEarlier = (municipality: string) =>
    setExpandedEarlier((prev) => {
      const next = new Set(prev);
      if (next.has(municipality)) next.delete(municipality);
      else next.add(municipality);
      return next;
    });

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-gray-01">
            {t("municipalitySources.title")}
          </h2>
          <p className="text-sm text-gray-02 mt-1 max-w-2xl">
            {t("municipalitySources.subtitle")}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={() => setIsInstructionsOpen(true)}
            aria-label={t("municipalitySources.instructionsButton")}
            title={t("municipalitySources.instructionsButton")}
          >
            <HelpCircle className="w-4 h-4" />
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => openAddDocument(null)}
            title={
              isAuthenticated
                ? undefined
                : t("municipalitySources.addLoginRequired")
            }
          >
            <Plus className="w-4 h-4 mr-1.5" />
            {t("municipalitySources.addDocument")}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={() => void refresh()}
            aria-label={t("municipalitySources.refresh")}
          >
            <RefreshCw className="w-4 h-4" />
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <label className="relative flex items-center">
          <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-gray-02" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("municipalitySources.searchPlaceholder")}
            aria-label={t("municipalitySources.searchPlaceholder")}
            className="h-9 w-56 rounded-md border border-gray-03 bg-gray-04/40 pl-8 pr-2.5 text-sm text-gray-01 focus:outline-none focus:border-blue-03"
          />
        </label>
        <label className="text-xs text-gray-02 flex items-center gap-2">
          {t("municipalitySources.filterCounty")}
          <select
            className="h-9 max-w-[16rem] rounded-md border border-gray-03 bg-gray-04/40 px-2 text-sm text-gray-01"
            value={county}
            onChange={(e) => setCounty(e.target.value)}
          >
            <option value="">{t("municipalitySources.countyAll")}</option>
            {COUNTIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs text-gray-02 flex items-center gap-2">
          {t("municipalitySources.filterRunState")}
          <select
            className="h-9 max-w-[16rem] rounded-md border border-gray-03 bg-gray-04/40 px-2 text-sm text-gray-01"
            value={runStateFilter}
            onChange={(e) =>
              setRunStateFilter(
                e.target.value as "" | "attention" | MunicipalitySourceRunState,
              )
            }
          >
            <option value="">{t("municipalitySources.runStateAll")}</option>
            <option value="attention">
              {t("municipalitySources.runStateAttention")}
            </option>
            {RUN_STATE_FILTERS.map((s) => (
              <option key={s} value={s}>
                {t(`municipalitySources.runState.${s}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-1.5 text-xs text-gray-02">
          <input
            type="checkbox"
            checked={needsUrlOnly}
            onChange={(e) => setNeedsUrlOnly(e.target.checked)}
            className="accent-purple-03"
          />
          {t("municipalitySources.needsUrl", { count: needsUrlCount })}
        </label>
        <span className="text-xs text-gray-02">
          {t("municipalitySources.count", { count: rows.length })}
        </span>
        {rows.length > 0 && (
          <span className="inline-flex items-center gap-1.5 text-xs">
            <span className="h-1.5 w-1.5 rounded-full bg-green-03" />
            <span className="text-green-03">{foundCount} found</span>
            <span className="text-gray-02">·</span>
            <span className="h-1.5 w-1.5 rounded-full bg-orange-03" />
            <span className="text-orange-03">
              {rows.length - foundCount} missing
            </span>
          </span>
        )}
        {county && primaryFoundCount > 0 && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isRunningRegion}
            onClick={() => void handleRunRegion(false)}
            className="max-w-none whitespace-nowrap border-green-03/40 text-green-03 hover:bg-green-03/10 hover:border-green-03"
            title={`Start the pipeline for ${primaryFoundCount} municipality document(s) with a url in ${county} — not their companion documents`}
          >
            {isRunningRegion ? (
              <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
            ) : (
              <Play className="h-3.5 w-3.5 mr-1.5" />
            )}
            {t("municipalitySources.runRegion", { count: primaryFoundCount })}
          </Button>
        )}
        {county && foundCount > primaryFoundCount && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isRunningRegion}
            onClick={() => void handleRunRegion(true)}
            className="max-w-none whitespace-nowrap border-purple-03/40 text-purple-03 hover:bg-purple-03/10 hover:border-purple-03"
            title={`Start the pipeline for all ${foundCount} documents with a url in ${county}, including companion documents`}
          >
            {isRunningRegion ? (
              <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
            ) : (
              <Play className="h-3.5 w-3.5 mr-1.5" />
            )}
            {t("municipalitySources.runRegionWithCompanions", {
              count: foundCount,
            })}
          </Button>
        )}
      </div>

      {isLoading && (
        <div className="flex justify-center p-8">
          <Loader2 className="w-6 h-6 text-blue-03 animate-spin" />
        </div>
      )}
      {error && (
        <p className="text-sm text-pink-03">
          {t("municipalitySources.error", { error })}
        </p>
      )}
      {!isLoading && !error && rows.length === 0 && (
        <p className="text-sm text-gray-02">{t("municipalitySources.empty")}</p>
      )}
      {!isLoading && rows.length > 0 && (
        <DataTableShell>
          <DataTable className="table-fixed w-full min-w-[88rem]">
            <DataTableHead>
              <tr>
                <th className="px-3 py-2 w-[10%]">
                  {t("municipalitySources.colMunicipality")}
                </th>
                <th className="px-3 py-2 w-[9%]">
                  {t("municipalitySources.colCounty")}
                </th>
                <th className="px-3 py-2 w-[14%]">
                  {t("municipalitySources.colPlanName")}
                </th>
                <th className="px-3 py-2 w-[20%]">
                  {t("municipalitySources.colUrl")}
                </th>
                <th className="px-3 py-2 w-[6%] text-center">
                  {t("municipalitySources.colWebsite")}
                </th>
                <th className="px-3 py-2 w-[7%]">
                  {t("municipalitySources.colYear")}
                </th>
                <th className="px-3 py-2 w-[17%]">
                  {t("municipalitySources.colNotes")}
                </th>
                <th className="px-3 py-2 w-[10%]">
                  {t("municipalitySources.colLastRun")}
                </th>
                <th className="px-3 py-2 w-[7%] text-center">
                  {t("municipalitySources.colRun")}
                </th>
              </tr>
            </DataTableHead>
            <DataTableBody>
              {groups.map((group) => {
                const isExpanded = expandedEarlier.has(group.municipality);
                return (
                  <Fragment key={group.municipality}>
                    <MunicipalityRow
                      source={group.head}
                      variant="head"
                      isWebsitePlan={
                        group.headIsWebsitePlan &&
                        (rowCountByMunicipality.get(group.municipality) ?? 0) >
                          1
                      }
                      onAddDocument={() => openAddDocument(group.municipality)}
                      onChanged={handleChanged}
                    />
                    {group.current.map((source) => (
                      <MunicipalityRow
                        key={source.id}
                        source={source}
                        variant="child"
                        onChanged={handleChanged}
                      />
                    ))}
                    {group.earlier.length > 0 && (
                      <tr>
                        <td colSpan={9} className="px-3 py-1">
                          <button
                            type="button"
                            onClick={() => toggleEarlier(group.municipality)}
                            className="flex items-center gap-1 pl-3.5 text-xs text-gray-02 hover:text-gray-01"
                            aria-expanded={isExpanded}
                          >
                            {isExpanded ? (
                              <ChevronDown className="h-3.5 w-3.5" />
                            ) : (
                              <ChevronRight className="h-3.5 w-3.5" />
                            )}
                            {t("municipalitySources.earlierPlans", {
                              count: group.earlier.length,
                            })}
                          </button>
                        </td>
                      </tr>
                    )}
                    {isExpanded &&
                      group.earlier.map((source) => (
                        <MunicipalityRow
                          key={source.id}
                          source={source}
                          variant="earlier"
                          onChanged={handleChanged}
                        />
                      ))}
                  </Fragment>
                );
              })}
            </DataTableBody>
          </DataTable>
        </DataTableShell>
      )}

      <AddDocumentModal
        open={isAddOpen}
        onOpenChange={setIsAddOpen}
        onCreated={(row) => setCreated((prev) => [...prev, row])}
      />
      <AddDocumentModal
        open={addFor != null}
        onOpenChange={(open) => {
          if (!open) setAddFor(null);
        }}
        municipality={addFor}
        onCreated={(row) => setCreated((prev) => [...prev, row])}
      />
      <WebsiteInstructionsModal
        open={isInstructionsOpen}
        onOpenChange={setIsInstructionsOpen}
      />
    </div>
  );
}
