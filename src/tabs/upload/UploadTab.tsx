import { useState, useCallback, useMemo } from "react";
import { FileText, Link2 } from "lucide-react";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/ui/tabs";
import { toast } from "sonner";
import { useI18n } from "@/contexts/I18nContext";
import { usePipelineMode } from "@/contexts/PipelineModeContext";
import { useBatches } from "@/hooks/useBatches";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/ui/button";
import { ConfirmDialog } from "@/ui/confirm-dialog";
import { LoadingSpinner } from "@/ui/loading-spinner";
import { FileUploadZone } from "./components/FileUploadZone";
import { UrlUploadForm } from "./components/UrlUploadForm";
import { UploadList } from "./components/UploadList";
import { UploadRunOptions } from "./components/UploadRunOptions";
import { UploadedFile, UrlInput } from "./types";
import { collectPdfFilesFromDataTransfer } from "@/lib/drag-drop-pdf-files";
import { validateUrls, extractCompanyFromUrl } from "@/lib/utils";
import { DEFAULT_RUN_ONLY, type RunOnlyWorkerId } from "@/lib/run-only-workers";
import {
  getClimatePlansPipelineWebhookUrl,
  CLIMATE_PLANS_PIPELINE_REPORT_TYPE_SLUG,
} from "@/config/api-env";
import { NEW_BATCH_DROPDOWN_VALUE } from "@/lib/garbo-batch-types";
import { resolvePipelineBatchId } from "@/lib/resolve-pipeline-batch-id";
import {
  UploadApiError,
  createJobsFromUrls,
  isUploadPdfsEnvelope,
  uploadPdfsToParsePdf,
} from "./lib/upload-api";
import { useTagOptions } from "./hooks/useTagOptions";
import {
  useMunicipalitySources,
  createMunicipalitySource,
} from "@/tabs/climate-pipeline/hooks/useMunicipalitySources";
import {
  registryRowForUpload,
  type UploadDocumentChoice,
  type UploadDocumentKind,
} from "./lib/registryRowForUpload";

const UPLOADED_PREFIX = "uploaded:";

type ManualUploadMode = "file" | "url";

type RemoveConfirmTarget = {
  id: string;
  name: string;
  source: "uploaded" | "processed";
  submitted?: boolean;
};

export function UploadTab() {
  const { t } = useI18n();
  const { pipelineMode } = usePipelineMode();
  const { isAuthenticated, isLoading: authLoading, login } = useAuth();
  const isClimatePlansPipeline = pipelineMode === "climate-plans";

  const [uploadMode, setUploadMode] = useState<ManualUploadMode>("url");
  const [isDragging, setIsDragging] = useState(false);
  const [uploadedFiles, setUploadedFiles] = useState<UploadedFile[]>([]);
  const [urlInput, setUrlInput] = useState("");
  const [processedUrls, setProcessedUrls] = useState<UrlInput[]>([]);
  const [autoApprove, setAutoApprove] = useState(true);
  const [runAllWorkers, setRunAllWorkers] = useState(false);
  const [selectedWorkers, setSelectedWorkers] =
    useState<RunOnlyWorkerId[]>(DEFAULT_RUN_ONLY);
  const [forceReindex, setForceReindex] = useState(false);
  const [forceRedescribeImagesToggle, setForceRedescribeImagesToggle] =
    useState(false);
  const [requireEmissionsPresence, setRequireEmissionsPresence] =
    useState(false);
  const [batchDropdownChoice, setBatchDropdownChoice] = useState<string>("");
  const [customBatchName, setCustomBatchName] = useState("");
  const {
    batches: existingBatches,
    isLoading: batchesLoading,
    refetch: refetchBatches,
  } = useBatches();
  const {
    tagOptions,
    loading: tagsLoading,
    error: tagsError,
  } = useTagOptions();
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [removeConfirm, setRemoveConfirm] =
    useState<RemoveConfirmTarget | null>(null);

  // Optional — picking one here means we already know for certain which
  // municipality this upload is, so there's nothing for extractMunicipality
  // to guess or a human to approve after the fact (see
  // climate-plans-pipeline's extractMunicipality: a MunicipalitySource row
  // for the exact url being run auto-approves it). Left unset, a plan
  // behaves exactly as it always has — a guess, then manual approval.
  const [selectedMunicipality, setSelectedMunicipality] = useState("");
  // With a municipality picked: what the upload is to it (its plan or a
  // companion document such as a handlingsplan), and optionally its year,
  // so the registry row the upload creates says so.
  const [documentKind, setDocumentKind] = useState<UploadDocumentKind>("plan");
  const [documentYear, setDocumentYear] = useState("");
  const [documentTitle, setDocumentTitle] = useState("");
  const documentChoice = useMemo<UploadDocumentChoice>(
    () => ({ kind: documentKind, year: documentYear, title: documentTitle }),
    [documentKind, documentYear, documentTitle],
  );
  // Registering is best-effort and never blocks the upload itself, but a
  // row that wasn't saved (e.g. a companion title the municipality already
  // has) must not vanish silently: without it the run falls back to the
  // municipality guess and manual approval.
  const warnIfNotRegistered = useCallback(
    (results: PromiseSettledResult<unknown>[]) => {
      const failed = results.filter(
        (r): r is PromiseRejectedResult => r.status === "rejected",
      );
      if (failed.length === 0) return;
      const reason = failed[0]!.reason;
      toast.warning(
        t("upload.registryRowFailed", {
          count: failed.length,
          message: reason instanceof Error ? reason.message : String(reason),
        }),
      );
    },
    [t],
  );
  const { sources: municipalitySources } = useMunicipalitySources("");
  const municipalityNames = useMemo(
    () => [...new Set(municipalitySources.map((s) => s.municipality))].sort(),
    [municipalitySources],
  );

  const runOnly =
    !isClimatePlansPipeline && !runAllWorkers && selectedWorkers.length > 0
      ? selectedWorkers
      : undefined;
  const tags =
    !isClimatePlansPipeline && selectedTags.length > 0
      ? selectedTags
      : undefined;
  const callbackUrl = isClimatePlansPipeline
    ? getClimatePlansPipelineWebhookUrl()
    : undefined;
  const reportTypeSlug = isClimatePlansPipeline
    ? CLIMATE_PLANS_PIPELINE_REPORT_TYPE_SLUG
    : undefined;
  // Climate plans are exactly the case this was built for — recover text
  // and describe diagrams Docling would otherwise leave as bare image
  // placeholders. No manual toggle; automatic whenever this pipeline is used.
  const readImages = isClimatePlansPipeline ? true : undefined;
  // Only meaningful alongside readImages — the toggle itself is only shown
  // for this pipeline (see UploadRunOptions), but guard here too so a
  // stale true value can never leak into the emissions pipeline's request.
  const forceRedescribeImages = isClimatePlansPipeline
    ? forceRedescribeImagesToggle
    : undefined;
  const effectiveForceReindex = isClimatePlansPipeline ? false : forceReindex;
  const effectiveRequireEmissionsPresence = isClimatePlansPipeline
    ? false
    : requireEmissionsPresence;

  const handleFileSubmit = useCallback(async () => {
    if (uploadedFiles.length === 0) {
      toast.error(t("upload.noPdfUploaded"));
      return;
    }

    if (
      !isClimatePlansPipeline &&
      !runAllWorkers &&
      selectedWorkers.length === 0
    ) {
      toast.error(t("upload.selectAtLeastOneWorker"));
      return;
    }

    if (
      batchDropdownChoice === NEW_BATCH_DROPDOWN_VALUE &&
      !customBatchName.trim()
    ) {
      toast.error(t("upload.batchNameRequired"));
      return;
    }

    let pipelineBatchId: string | undefined;
    try {
      pipelineBatchId = await resolvePipelineBatchId({
        batchDropdownChoice,
        customBatchName,
      });
    } catch (e) {
      toast.error(
        t("upload.couldNotAddJobs", {
          message: e instanceof Error ? e.message : t("upload.unknownError"),
        }),
      );
      return;
    }

    try {
      const result = await uploadPdfsToParsePdf({
        files: uploadedFiles.map(({ file }) => file),
        autoApprove,
        forceReindex: effectiveForceReindex,
        requireEmissionsPresence: effectiveRequireEmissionsPresence,
        batchId: pipelineBatchId,
        runOnly,
        tags,
        callbackUrl,
        reportTypeSlug,
        readImages,
        forceRedescribeImages,
      });

      const reusedCount = isUploadPdfsEnvelope(result)
        ? result.uploads.filter((u) => u.reusedExisting).length
        : 0;

      // Best-effort, same reasoning as the url-paste path — never blocks
      // the upload that just succeeded. Only possible when the response
      // actually carries each file's real publicUrl (the envelope shape).
      if (selectedMunicipality && isUploadPdfsEnvelope(result)) {
        const registered = await Promise.allSettled(
          result.uploads.map((u) =>
            createMunicipalitySource(
              registryRowForUpload(
                selectedMunicipality,
                u.publicUrl,
                u.filename,
                documentChoice,
                result.uploads.length,
              ),
            ),
          ),
        );
        warnIfNotRegistered(registered);
      }

      const newUrls: UrlInput[] = uploadedFiles.map(
        ({ file, id, company }) => ({
          url: `uploaded:${file.name}`,
          id,
          company,
        }),
      );
      setProcessedUrls((prev) => [...prev, ...newUrls]);
      setUploadedFiles([]);
      toast.success(
        t("upload.filesSubmitted", { count: uploadedFiles.length }),
      );
      if (reusedCount > 0) {
        toast.info(t("upload.storageDeduplicated", { count: reusedCount }));
      }
      if (batchDropdownChoice === NEW_BATCH_DROPDOWN_VALUE) {
        refetchBatches();
      }
    } catch (error) {
      console.error("Failed to upload files:", error);
      if (error instanceof UploadApiError && error.status === 413) {
        toast.error(t("upload.fileTooLarge"));
        return;
      }
      const errorMessage =
        error instanceof Error ? error.message : t("upload.unknownError");
      toast.error(t("upload.couldNotAddJobs", { message: errorMessage }));
    }
  }, [
    uploadedFiles,
    autoApprove,
    isClimatePlansPipeline,
    runAllWorkers,
    selectedWorkers,
    effectiveForceReindex,
    effectiveRequireEmissionsPresence,
    batchDropdownChoice,
    customBatchName,
    runOnly,
    tags,
    callbackUrl,
    reportTypeSlug,
    readImages,
    forceRedescribeImages,
    selectedMunicipality,
    documentChoice,
    warnIfNotRegistered,
    t,
    refetchBatches,
  ]);

  const addUploadedPdfFiles = useCallback(
    (files: File[]) => {
      if (files.length === 0) {
        toast.error(t("upload.onlyPdfAllowed"));
        return;
      }

      const newFiles = files.map((file) => ({
        file,
        id: crypto.randomUUID(),
        company: file.name.split("_")[0],
      }));

      setUploadedFiles((prev) => [...prev, ...newFiles]);
      toast.success(t("upload.filesUploaded", { count: files.length }));
    },
    [t],
  );

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  }, []);

  const handleDrop = useCallback(
    async (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragging(false);
      const files = await collectPdfFilesFromDataTransfer(e.dataTransfer);
      addUploadedPdfFiles(files);
    },
    [addUploadedPdfFiles],
  );

  const handleFileInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const files = Array.from(e.target.files ?? []).filter(
        (file) =>
          file.type === "application/pdf" ||
          file.name.toLowerCase().endsWith(".pdf"),
      );
      e.target.value = "";
      addUploadedPdfFiles(files);
    },
    [addUploadedPdfFiles],
  );

  const handleUrlSubmit = useCallback(async () => {
    // Split the input by newlines and filter out empty lines
    // ignorera om filerna slutar på pdf eller ej- vissa kommer inte göra det men ändå vara giltiga pdf:er.
    const urlLines = urlInput
      .split("\n")
      .map((url) => url.trim())
      .filter((url) => url);

    if (urlLines.length === 0) {
      toast.error(t("upload.noValidPdfLinks"));
      return;
    }

    // Validate URLs and filter out invalid ones
    const { valid: urls, invalid: invalidUrls } = validateUrls(urlLines);

    if (invalidUrls.length > 0) {
      toast.warning(
        t("upload.invalidUrlsSkipped", { count: invalidUrls.length }),
      );
    }

    if (urls.length === 0) {
      toast.error(t("upload.noValidPdfLinks"));
      return;
    }

    if (
      !isClimatePlansPipeline &&
      !runAllWorkers &&
      selectedWorkers.length === 0
    ) {
      toast.error(t("upload.selectAtLeastOneWorker"));
      return;
    }

    if (
      batchDropdownChoice === NEW_BATCH_DROPDOWN_VALUE &&
      !customBatchName.trim()
    ) {
      toast.error(t("upload.batchNameRequired"));
      return;
    }

    let pipelineBatchId: string | undefined;
    try {
      pipelineBatchId = await resolvePipelineBatchId({
        batchDropdownChoice,
        customBatchName,
      });
    } catch (e) {
      toast.error(
        t("upload.couldNotAddJobs", {
          message: e instanceof Error ? e.message : t("upload.unknownError"),
        }),
      );
      return;
    }

    // Send batch job creation request to the custom API
    // When "Alla" is chosen, omit runOnly so pipeline-api runs all steps.
    try {
      const result = await createJobsFromUrls({
        urls,
        autoApprove,
        forceReindex: effectiveForceReindex,
        requireEmissionsPresence: effectiveRequireEmissionsPresence,
        batchId: pipelineBatchId,
        runOnly,
        tags,
        callbackUrl,
        reportTypeSlug,
        readImages,
        forceRedescribeImages,
      });
      console.log("Jobs created successfully:", result);

      const envelope =
        !Array.isArray(result) && result && typeof result === "object"
          ? result
          : null;
      const cached =
        envelope && Array.isArray(envelope.cached)
          ? envelope.cached
          : undefined;
      const cacheErrors =
        envelope && Array.isArray(envelope.errors)
          ? envelope.errors
          : undefined;
      const failedUrls = new Set(
        (cacheErrors ?? [])
          .map((e) => (e && typeof e.url === "string" ? e.url : ""))
          .filter(Boolean),
      );
      const succeededUrls = urls.filter((u) => !failedUrls.has(u));

      // Best-effort — a failure here (e.g. this exact url was somehow
      // already registered) must never block the real upload, which just
      // succeeded. Falls back to today's guess-then-approve flow for
      // whichever urls didn't get registered rather than erroring.
      if (selectedMunicipality) {
        const registered = await Promise.allSettled(
          succeededUrls.map((url) =>
            createMunicipalitySource(
              registryRowForUpload(
                selectedMunicipality,
                url,
                url,
                documentChoice,
                succeededUrls.length,
              ),
            ),
          ),
        );
        warnIfNotRegistered(registered);
      }

      if (Array.isArray(cached) && cached.length > 0) {
        const reused = cached.filter(
          (c) => (c as { reusedExisting?: boolean })?.reusedExisting,
        ).length;
        toast.info(
          t("upload.pdfCachedSummary", { total: cached.length, reused }),
        );
      }

      if (cacheErrors && cacheErrors.length > 0 && succeededUrls.length > 0) {
        toast.warning(
          t("upload.pdfCachePartialFailure", {
            failed: cacheErrors.length,
            succeeded: succeededUrls.length,
            total: urls.length,
          }),
        );
      }

      const newUrls = succeededUrls.map((url) => ({
        url,
        id: crypto.randomUUID(),
        company: extractCompanyFromUrl(url),
      }));

      setProcessedUrls((prev) => {
        const updatedUrls = [...prev, ...newUrls];
        toast.success(t("upload.linksAdded", { count: succeededUrls.length }));
        return updatedUrls;
      });

      // Clear the input field
      setUrlInput("");
      if (batchDropdownChoice === NEW_BATCH_DROPDOWN_VALUE) {
        refetchBatches();
      }
    } catch (error) {
      console.error("Failed to add jobs:", error);
      if (error instanceof UploadApiError && error.status === 413) {
        toast.error(t("upload.fileTooLarge"));
        return;
      }
      const errorMessage =
        error instanceof Error ? error.message : t("upload.unknownError");
      toast.error(t("upload.couldNotAddJobs", { message: errorMessage }));
    }
  }, [
    urlInput,
    autoApprove,
    isClimatePlansPipeline,
    runAllWorkers,
    selectedWorkers,
    effectiveForceReindex,
    effectiveRequireEmissionsPresence,
    batchDropdownChoice,
    customBatchName,
    runOnly,
    tags,
    callbackUrl,
    reportTypeSlug,
    readImages,
    forceRedescribeImages,
    selectedMunicipality,
    documentChoice,
    warnIfNotRegistered,
    t,
    refetchBatches,
  ]);

  const handleWorkerToggle = useCallback(
    (workerId: RunOnlyWorkerId, checked: boolean) => {
      setSelectedWorkers((prev) =>
        checked ? [...prev, workerId] : prev.filter((id) => id !== workerId),
      );
    },
    [],
  );

  const handleRemoveUploadedFile = useCallback(
    (id: string) => {
      const file = uploadedFiles.find((item) => item.id === id);
      if (!file) return;
      setRemoveConfirm({
        id,
        name: file.file.name,
        source: "uploaded",
      });
    },
    [uploadedFiles],
  );

  const handleRemoveProcessedItem = useCallback(
    (id: string) => {
      const item = processedUrls.find((entry) => entry.id === id);
      if (!item) return;
      const name = item.url.startsWith(UPLOADED_PREFIX)
        ? item.url.slice(UPLOADED_PREFIX.length)
        : item.url;
      setRemoveConfirm({
        id,
        name,
        source: "processed",
        submitted: item.url.startsWith(UPLOADED_PREFIX),
      });
    },
    [processedUrls],
  );

  const closeRemoveConfirm = useCallback(() => {
    setRemoveConfirm(null);
  }, []);

  const handleConfirmRemove = useCallback(() => {
    if (!removeConfirm) return;

    if (removeConfirm.source === "uploaded") {
      setUploadedFiles((prev) =>
        prev.filter((file) => file.id !== removeConfirm.id),
      );
    } else {
      setProcessedUrls((prev) =>
        prev.filter((item) => item.id !== removeConfirm.id),
      );
    }
    closeRemoveConfirm();
  }, [removeConfirm, closeRemoveConfirm]);

  const removeConfirmDescription = removeConfirm
    ? removeConfirm.source === "uploaded"
      ? t("upload.confirmRemovePendingFile", { name: removeConfirm.name })
      : removeConfirm.submitted
        ? t("upload.confirmRemoveSubmittedFile", { name: removeConfirm.name })
        : t("upload.confirmRemoveLink", { name: removeConfirm.name })
    : "";

  if (authLoading) {
    return (
      <div className="flex justify-center py-12 bg-gray-04/80 backdrop-blur-sm rounded-lg">
        <LoadingSpinner label={t("common.loading")} />
      </div>
    );
  }

  // Default landing is /upload; do not auto-redirect to GitHub OAuth — that
  // loops on failed login "Back" and after logout from this tab.
  if (!isAuthenticated) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 py-12 bg-gray-04/80 backdrop-blur-sm rounded-lg">
        <p className="text-sm text-gray-02 text-center max-w-md">
          {t("auth.loginRequiredMessage")}
        </p>
        <Button onClick={() => login()}>{t("auth.loginWithGitHub")}</Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {isClimatePlansPipeline && (
        <label className="block max-w-sm text-sm">
          <span className="text-gray-02">
            Municipality (optional) — skip the extraction guess and approval
            step by confirming it up front
          </span>
          <select
            className="mt-1 w-full h-9 rounded-md border border-gray-03 bg-gray-04/40 px-2 text-sm text-gray-01"
            value={selectedMunicipality}
            onChange={(e) => setSelectedMunicipality(e.target.value)}
          >
            <option value="">Let it guess (review after)</option>
            {municipalityNames.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </label>
      )}
      {isClimatePlansPipeline && selectedMunicipality && (
        <div className="flex flex-wrap items-end gap-3 text-sm">
          <label className="block">
            <span className="text-gray-02">{t("upload.documentKind")}</span>
            <select
              className="mt-1 block h-9 rounded-md border border-gray-03 bg-gray-04/40 px-2 text-sm text-gray-01"
              value={documentKind}
              onChange={(e) =>
                setDocumentKind(e.target.value as UploadDocumentKind)
              }
            >
              <option value="plan">{t("upload.documentKindPlan")}</option>
              <option value="companion">
                {t("upload.documentKindCompanion")}
              </option>
            </select>
          </label>
          <label className="block">
            <span className="text-gray-02">{t("upload.documentYear")}</span>
            <input
              type="number"
              inputMode="numeric"
              min={1990}
              max={2100}
              placeholder={t("upload.documentYearPlaceholder")}
              className="mt-1 block h-9 w-28 rounded-md border border-gray-03 bg-gray-04/40 px-2 text-sm text-gray-01"
              value={documentYear}
              onChange={(e) => setDocumentYear(e.target.value)}
            />
          </label>
          {documentKind === "companion" && (
            <label className="block min-w-[16rem] flex-1">
              <span className="text-gray-02">{t("upload.documentTitle")}</span>
              <input
                type="text"
                placeholder={t("upload.documentTitlePlaceholder")}
                className="mt-1 block h-9 w-full rounded-md border border-gray-03 bg-gray-04/40 px-2 text-sm text-gray-01"
                value={documentTitle}
                onChange={(e) => setDocumentTitle(e.target.value)}
              />
            </label>
          )}
        </div>
      )}
      <Tabs
        value={uploadMode}
        onValueChange={(value) => setUploadMode(value as ManualUploadMode)}
        className="w-full"
      >
        <TabsList className="inline-flex bg-gray-04/50 p-1 rounded-full">
          <TabsTrigger value="url" className="rounded-full">
            <Link2 className="w-4 h-4 mr-2" />
            {t("upload.links")}
          </TabsTrigger>
          <TabsTrigger value="file" className="rounded-full">
            <FileText className="w-4 h-4 mr-2" />
            {t("upload.files")}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="url">
          <UploadRunOptions
            pipelineMode={pipelineMode}
            forceRedescribeImages={forceRedescribeImagesToggle}
            onForceRedescribeImagesChange={setForceRedescribeImagesToggle}
            batch={{
              existingBatches,
              batchesLoading,
              batchDropdownChoice,
              onBatchDropdownChoiceChange: setBatchDropdownChoice,
              customBatchName,
              onCustomBatchNameChange: setCustomBatchName,
            }}
            tags={{
              tagOptions,
              tagsLoading,
              tagsError,
              selectedTags,
              onSelectedTagsChange: setSelectedTags,
            }}
            workers={{
              runAllWorkers,
              onRunAllWorkersChange: setRunAllWorkers,
              selectedWorkers,
              onSelectedWorkersChange: handleWorkerToggle,
              forceReindex,
              onForceReindexChange: setForceReindex,
              requireEmissionsPresence,
              onRequireEmissionsPresenceChange: setRequireEmissionsPresence,
              hideEmissionsPresenceToggle: isClimatePlansPipeline,
            }}
          />
          <UrlUploadForm
            urlInput={urlInput}
            onUrlInputChange={setUrlInput}
            autoApprove={autoApprove}
            onAutoApproveChange={setAutoApprove}
            pipelineMode={pipelineMode}
            onSubmit={handleUrlSubmit}
          />
        </TabsContent>

        <TabsContent value="file">
          <UploadRunOptions
            pipelineMode={pipelineMode}
            forceRedescribeImages={forceRedescribeImagesToggle}
            onForceRedescribeImagesChange={setForceRedescribeImagesToggle}
            batch={{
              existingBatches,
              batchesLoading,
              batchDropdownChoice,
              onBatchDropdownChoiceChange: setBatchDropdownChoice,
              customBatchName,
              onCustomBatchNameChange: setCustomBatchName,
            }}
            tags={{
              tagOptions,
              tagsLoading,
              tagsError,
              selectedTags,
              onSelectedTagsChange: setSelectedTags,
            }}
            workers={{
              runAllWorkers,
              onRunAllWorkersChange: setRunAllWorkers,
              selectedWorkers,
              onSelectedWorkersChange: handleWorkerToggle,
              forceReindex,
              onForceReindexChange: setForceReindex,
              requireEmissionsPresence,
              onRequireEmissionsPresenceChange: setRequireEmissionsPresence,
              hideEmissionsPresenceToggle: isClimatePlansPipeline,
            }}
          />
          <FileUploadZone
            isDragging={isDragging}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            onInputChange={handleFileInputChange}
            uploadedFiles={uploadedFiles}
            autoApprove={autoApprove}
            onAutoApproveChange={setAutoApprove}
            pipelineMode={pipelineMode}
            onFileSubmit={handleFileSubmit}
          />
        </TabsContent>
      </Tabs>

      <UploadList
        uploadMode={uploadMode}
        uploadedFiles={uploadedFiles}
        processedUrls={processedUrls}
        onRemoveUploadedFile={handleRemoveUploadedFile}
        onRemoveProcessedItem={handleRemoveProcessedItem}
      />

      <ConfirmDialog
        open={!!removeConfirm}
        onOpenChange={(open) => !open && closeRemoveConfirm()}
        title={t("upload.removeFileTitle")}
        description={removeConfirmDescription}
        cancelLabel={t("upload.cancel")}
        confirmLabel={t("upload.removeFile")}
        confirmVariant="danger"
        onConfirm={handleConfirmRemove}
      />
    </div>
  );
}
