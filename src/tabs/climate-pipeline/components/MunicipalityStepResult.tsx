import { useEffect, useMemo, useState } from "react";
import { Check, Loader2, Pencil } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/ui/button";
import { cn } from "@/lib/utils";
import {
  updatePlanMunicipality,
  type ClimatePlanDetail,
} from "../hooks/useClimatePlanDetail";
import type { PipelineReview } from "../hooks/usePipelineReviews";
import { reviewKey } from "../hooks/usePipelineReviews";
import { ReviewControls } from "./ReviewControls";
import type { ReviewContext } from "./reviewContext";
import { MetaChip, QaFooter } from "./stepResultListUi";
import { ApproveButton } from "./stepResultDialogChrome";
import {
  municipalityNameFromSuggestion,
  municipalitySuggestEditor,
} from "./structuredSuggestEditors";
import { useMunicipalitySources } from "../hooks/useMunicipalitySources";
import { matchRegistryName } from "../lib/registryNameMatch";

export function MunicipalityStepResult({
  planId,
  detail,
  step,
  reviewCtx,
  onSaved,
}: {
  planId: string;
  detail: ClimatePlanDetail;
  step: string;
  reviewCtx: ReviewContext;
  onSaved: () => void;
}) {
  const currentName =
    detail.municipality?.name ?? detail.extractedMunicipalityName ?? "";
  const [draft, setDraft] = useState(currentName);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    setDraft(currentName);
  }, [currentName, planId]);

  const entityKey = reviewKey(step, "municipality", planId);
  const review = reviewCtx.reviewsByEntity.get(entityKey);
  const suggestedName = municipalityNameFromSuggestion(review?.suggestedValue);
  const trimmedDraft = draft.trim();

  // Approval links the plan to a Municipality by exact name, so show
  // whether the name is the registry's, and offer the registry's names to
  // search and pick from.
  const { sources: registrySources, isLoading: registryLoading } =
    useMunicipalitySources("");
  const registryNames = useMemo(
    () => [...new Set(registrySources.map((s) => s.municipality))].sort(),
    [registrySources],
  );
  const registryMatch = useMemo(
    () => matchRegistryName(draft, registryNames),
    [draft, registryNames],
  );
  const registryListId = `registry-municipalities-${planId}`;
  const dirty = trimmedDraft !== currentName.trim();
  const canSave = trimmedDraft.length > 0 && (dirty || !detail.municipality);
  const canApplySuggestion =
    !!suggestedName &&
    suggestedName !== currentName.trim() &&
    review?.status === "SUGGESTED_FIX";

  const adoptedDisplay = detail.adoptedAt
    ? new Date(detail.adoptedAt).toLocaleDateString()
    : detail.adoptedAtText;
  const coverageDisplay =
    detail.coveragePeriodText ??
    (detail.coveragePeriodStart
      ? `${detail.coveragePeriodStart}–${detail.coveragePeriodEnd ?? "?"}`
      : null);

  const suggestEditor = useMemo(
    () => municipalitySuggestEditor(currentName || null),
    [currentName],
  );

  const saveName = async (name: string) => {
    const trimmed = name.trim();
    if (!trimmed) {
      toast.error("Municipality name cannot be empty");
      return;
    }
    setIsSaving(true);
    try {
      const result = await updatePlanMunicipality(planId, trimmed);
      toast.success(
        `Saved municipality — linked to ${result.municipalityName}`,
      );
      setDraft(result.municipalityName);
      onSaved();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to save municipality",
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-4 text-sm min-w-0">
      <div className="space-y-2">
        <h3 className="text-lg font-semibold text-gray-01 break-words">
          {detail.documentTitle ?? "Untitled document"}
        </h3>
        <div className="flex flex-wrap items-center gap-1.5">
          {adoptedDisplay && (
            <MetaChip label="Adopted" tone="score">
              {adoptedDisplay}
            </MetaChip>
          )}
          {coverageDisplay && (
            <MetaChip label="Covers" tone="type">
              {coverageDisplay}
            </MetaChip>
          )}
          <ApproveButton
            planId={planId}
            extractedName={detail.extractedMunicipalityName}
            approvedName={detail.municipality?.name ?? null}
            municipalityNameOverride={dirty ? trimmedDraft : undefined}
            onApproved={onSaved}
          />
        </div>

        <div className="rounded-md border border-gray-03/80 bg-gray-05/40 p-3 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-medium text-gray-02 uppercase tracking-wide">
            <Pencil className="h-3 w-3" />
            Municipality name
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Search the registry, e.g. Stockholm"
              list={registryListId}
              autoComplete="off"
              disabled={isSaving}
              className={cn(
                "h-9 min-w-[12rem] flex-1 rounded-md border border-gray-03 bg-gray-04/40 px-2.5 text-sm text-gray-01",
                "focus:outline-none focus:border-blue-03",
              )}
              onKeyDown={(e) => {
                if (e.key === "Enter" && canSave && !isSaving) {
                  void saveName(draft);
                }
              }}
            />
            <Button
              type="button"
              size="sm"
              disabled={!canSave || isSaving}
              onClick={() => void saveName(draft)}
              className="h-9 px-3 text-xs"
              title="Write this name to the plan, link the Municipality row, and mark approved"
            >
              {isSaving ? (
                <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
              ) : (
                <Check className="w-3.5 h-3.5 mr-1.5" />
              )}
              {detail.municipality ? "Save name" : "Save & approve"}
            </Button>
            {canApplySuggestion && suggestedName && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isSaving}
                onClick={() => void saveName(suggestedName)}
                className="h-9 px-3 text-xs border-blue-03/40 text-blue-03 hover:bg-blue-03/10"
                title={`Apply suggested name "${suggestedName}" to the plan`}
              >
                Apply suggestion
              </Button>
            )}
          </div>
          <datalist id={registryListId}>
            {registryNames.map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
          {!registryLoading && registryNames.length > 0 && (
            <RegistryMatchHint
              match={registryMatch}
              disabled={isSaving}
              onUse={(name) => setDraft(name)}
            />
          )}
          <p className="text-xs text-gray-02">
            Correct a null or wrong extraction here. Saving updates the plan in
            the database and links it to that municipality (approves if still
            pending).
          </p>
          {detail.municipality &&
            detail.extractedMunicipalityName &&
            detail.municipality.name !== detail.extractedMunicipalityName && (
              <p className="text-xs text-gray-02">
                Originally extracted as &ldquo;
                {detail.extractedMunicipalityName}&rdquo;
              </p>
            )}
          {canApplySuggestion && suggestedName && (
            <p className="text-xs text-blue-03">
              Pending suggestion: &ldquo;{suggestedName}&rdquo;
            </p>
          )}
        </div>
      </div>
      {detail.documentDescription && (
        <p className="text-sm text-gray-01 border-l-2 border-gray-03 pl-3 italic">
          {detail.documentDescription}
        </p>
      )}
      <QaFooter>
        <ReviewControls
          planId={planId}
          step={step}
          entityType="municipality"
          entityId={planId}
          reviewedSnapshot={{
            extractedMunicipalityName: detail.extractedMunicipalityName,
            approvedMunicipalityName: detail.municipality?.name ?? null,
          }}
          review={review}
          defaultSuggestedValue={{
            municipalityName: detail.extractedMunicipalityName ?? "",
          }}
          suggestEditor={suggestEditor}
          onChanged={(next: PipelineReview | null) =>
            reviewCtx.onReviewChanged(next, entityKey)
          }
        />
      </QaFooter>
    </div>
  );
}

function RegistryMatchHint({
  match,
  disabled,
  onUse,
}: {
  match: ReturnType<typeof matchRegistryName>;
  disabled: boolean;
  onUse: (name: string) => void;
}) {
  if (match.kind === "empty") return null;
  if (match.kind === "exact") {
    return (
      <p className="flex items-center gap-1.5 text-xs text-green-03">
        <Check className="h-3.5 w-3.5" />
        Links to registry: {match.name}
      </p>
    );
  }
  if (match.kind === "spelling") {
    return (
      <p className="flex flex-wrap items-center gap-1.5 text-xs text-orange-03">
        The registry spells it &ldquo;{match.name}&rdquo;. Saving this spelling
        would create a separate municipality.
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled}
          onClick={() => onUse(match.name)}
          className="h-6 px-2 text-xs border-orange-03/40 text-orange-03 hover:bg-orange-03/10"
        >
          Use &ldquo;{match.name}&rdquo;
        </Button>
      </p>
    );
  }
  return (
    <p className="text-xs text-orange-03">
      Not found in the registry. Check the name, or search and pick one from the
      list.
    </p>
  );
}
