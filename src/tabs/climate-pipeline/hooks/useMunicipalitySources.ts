import { useCallback, useEffect, useState } from "react";
import {
  CLIMATE_PLANS_PIPELINE_REPORT_TYPE_SLUG,
  getClimatePlansPipelineApiUrl,
  getClimatePlansPipelineWebhookUrl,
} from "@/config/api-env";
import { authenticatedFetch } from "@/lib/api-helpers";
import { createJobsFromUrls } from "@/tabs/upload/lib/upload-api";

export type MunicipalitySourceOrigin = "seed" | "companion" | "manual";

export type MunicipalitySourceRunStatus = "started" | "failed";

/** How far the document has got through the pipeline (computed by the
 * pipeline API from the url's plan and its latest step rows). */
export type MunicipalitySourceRunState =
  | "no_url"
  | "not_run"
  | "start_failed"
  | "started_no_plan"
  | "running"
  | "failed"
  | "incomplete"
  | "done";

export interface MunicipalitySource {
  id: string;
  municipality: string;
  county: string;
  url: string | null;
  contact: string | null;
  adoptedYear: number | null;
  planName: string | null;
  notes: string | null;
  lastRunAt: string | null;
  /** Null for a row that's never been run. "failed" means a run was
   * actually attempted and didn't take — distinct from never having run
   * at all, which a blank lastRunAt alone can't tell apart. */
  lastRunStatus: MunicipalitySourceRunStatus | null;
  /** Null for the original one-row-per-municipality seed data (the
   * municipality's main plan) — set for a row discovered via a companion
   * document reference, or added manually, so several rows for the same
   * municipality can be told apart. */
  documentTitle: string | null;
  source: MunicipalitySourceOrigin;
  /** When true, Klimatkollen uses this row (at most one per municipality). */
  websitePrimary: boolean;
  /** Our GCS-cached PDF (same meaning as ClimatePlan.pdfCacheUrl). */
  pdfCacheUrl?: string | null;
  sha256?: string | null;
  createdAt: string;
  updatedAt: string;
  /** Absent from an older pipeline API. */
  runState?: MunicipalitySourceRunState;
  /** The plan run for this row, when one exists. */
  planId?: string | null;
  /** How planId was found: "url" (run from this row's url), "sha256" (the
   * same PDF uploaded as a file) or "name" (a plan for this municipality
   * that matched no row exactly, e.g. a file upload — the municipality was
   * run, not necessarily this exact link). Absent from an older API. */
  planMatch?: MunicipalitySourcePlanMatch | null;
  /** When the matched plan's pipeline last started a step — also covers
   * file uploads and reruns started outside this tab, which never set
   * lastRunAt. Absent from an older API. */
  planLastRunAt?: string | null;
}

export type MunicipalitySourcePlanMatch = "url" | "sha256" | "name";

export type MunicipalitySourceEdit = Partial<
  Pick<
    MunicipalitySource,
    | "county"
    | "url"
    | "contact"
    | "adoptedYear"
    | "planName"
    | "notes"
    | "documentTitle"
    | "websitePrimary"
  >
> & {
  /** Plan or companion. The municipality's main (seed) row keeps its type;
   * the API refuses a companion without a title. */
  source?: Exclude<MunicipalitySourceOrigin, "seed">;
};

export function useMunicipalitySources(county: string) {
  const [sources, setSources] = useState<MunicipalitySource[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchSources = useCallback(async () => {
    setIsLoading(true);
    try {
      const params = new URLSearchParams();
      if (county) params.set("county", county);
      const res = await fetch(
        `${getClimatePlansPipelineApiUrl()}/municipality-sources?${params.toString()}`,
      );
      if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
      setSources((await res.json()) as MunicipalitySource[]);
      setError(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load municipalities",
      );
    } finally {
      setIsLoading(false);
    }
  }, [county]);

  useEffect(() => {
    void fetchSources();
  }, [fetchSources]);

  return { sources, isLoading, error, refresh: fetchSources };
}

export async function updateMunicipalitySource(
  id: string,
  edit: MunicipalitySourceEdit,
): Promise<MunicipalitySource> {
  const res = await authenticatedFetch(
    `${getClimatePlansPipelineApiUrl()}/municipality-sources/${id}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(edit),
    },
  );
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `${res.status} ${res.statusText}`);
  }
  return (await res.json()) as MunicipalitySource;
}

export interface NewMunicipalitySource {
  municipality: string;
  /** Required for a human-curated entry (the "Add a document" modal) —
   * optional for the Upload tab's "pick a municipality" case, which only
   * needs a registry row to exist so extractMunicipality's url match
   * auto-approves the run. */
  documentTitle?: string | null;
  county?: string;
  url?: string | null;
  contact?: string | null;
  adoptedYear?: number | null;
  planName?: string | null;
  notes?: string | null;
  /** "manual" (default): a plan, e.g. a newer or older version of the
   * municipality's plan. "companion": an attachment to the plan. */
  source?: Exclude<MunicipalitySourceOrigin, "seed">;
}

/** Adds a document a human already knows about but auto-discovery
 * (groupDocumentReferences, when a companion reference is found) hasn't.
 * county is optional — the backend inherits it from the municipality's
 * existing primary row when omitted. */
export async function createMunicipalitySource(
  input: NewMunicipalitySource,
): Promise<MunicipalitySource> {
  const res = await authenticatedFetch(
    `${getClimatePlansPipelineApiUrl()}/municipality-sources`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    },
  );
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `${res.status} ${res.statusText}`);
  }
  return (await res.json()) as MunicipalitySource;
}

/** Manual correction only — for a row whose real run (createJobsFromUrls)
 * succeeded but whose bookkeeping call failed separately, or vice versa.
 * Not part of the normal run flow; exposed as a "mark as run"/"mark as
 * failed" action in the UI for exactly this recovery case. */
export async function markMunicipalitySourceRun(
  id: string,
  status: MunicipalitySourceRunStatus,
): Promise<MunicipalitySource> {
  const res = await authenticatedFetch(
    `${getClimatePlansPipelineApiUrl()}/municipality-sources/${id}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        lastRunAt: new Date().toISOString(),
        lastRunStatus: status,
      }),
    },
  );
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `${res.status} ${res.statusText}`);
  }
  return (await res.json()) as MunicipalitySource;
}

/** Triggers the real docling parse + Chroma indexing via the same
 * createJobsFromUrls call the upload tab uses to add a climate plan —
 * garbo posts the parsed markdown to our own /webhook once it's done,
 * which is what actually enqueues extractMunicipality. Enqueuing that
 * job directly (skipping this call) fails for any url not already
 * indexed in Chroma from a prior upload.
 *
 * createJobsFromUrls can come back 200 OK with this url still listed in
 * its own `errors` array (a batch call can partially fail without
 * throwing) — status reflects that real outcome, not just "the request
 * didn't throw". The backend /run call after it is bookkeeping only
 * (records lastRunAt/lastRunStatus), retried once since it's a separate
 * request from the real trigger above and losing it silently once already
 * left a started run unrecorded. */
/** Prefer stable GCS copy when we have pdfCacheUrl + sha256 (pipeline-api
 * pdfCacheHints skips re-fetching a possibly-dead municipal url). */
function pdfCacheHintForRow(row: {
  url: string;
  pdfCacheUrl?: string | null;
  sha256?: string | null;
}): { sourceUrl: string; publicUrl: string; sha256: string } | undefined {
  const publicUrl = row.pdfCacheUrl?.trim();
  const sha256 = row.sha256?.trim();
  if (!publicUrl || !sha256) return undefined;
  try {
    if (new URL(publicUrl).hostname !== "storage.googleapis.com") {
      return undefined;
    }
  } catch {
    return undefined;
  }
  return { sourceUrl: row.url, publicUrl, sha256 };
}

export async function runMunicipalitySource(
  id: string,
  url: string,
  opts?: { pdfCacheUrl?: string | null; sha256?: string | null },
): Promise<void> {
  const hint = pdfCacheHintForRow({
    url,
    pdfCacheUrl: opts?.pdfCacheUrl,
    sha256: opts?.sha256,
  });
  const result = await createJobsFromUrls({
    urls: [url],
    autoApprove: false,
    forceReindex: false,
    readImages: true,
    // Without this, a byte-identical picture just replays its old cached
    // VLM description -- including a bad one, e.g. a garbled OCR read
    // from an earlier run. This button is specifically "run it again",
    // so a stale image description is exactly the kind of thing it
    // should fix, not silently keep.
    forceRedescribeImages: true,
    callbackUrl: getClimatePlansPipelineWebhookUrl(),
    reportTypeSlug: CLIMATE_PLANS_PIPELINE_REPORT_TYPE_SLUG,
    ...(hint ? { pdfCacheHints: [hint] } : {}),
  });
  const status: MunicipalitySourceRunStatus =
    !Array.isArray(result) && result.errors?.some((e) => e.url === url)
      ? "failed"
      : "started";

  await postWithRetry(
    `${getClimatePlansPipelineApiUrl()}/municipality-sources/${id}/run`,
    {
      status,
    },
  );
}

export interface RunRegionResult {
  county: string;
  started: { id: string; municipality: string }[];
  failed: { id: string; municipality: string }[];
  skippedNoUrl: string[];
}

/** One retry, short backoff — covers the transient case (a dev-server
 * restart, a network blip) that otherwise silently loses every row's
 * bookkeeping after createJobsFromUrls already started real jobs. Not a
 * guarantee: if it still fails, the caller's catch block is responsible
 * for telling the user exactly which rows need the manual
 * markMunicipalitySourceRun fallback above. */
async function postWithRetry(url: string, body: unknown): Promise<Response> {
  for (let attempt = 1; attempt <= 2; attempt++) {
    const res = await authenticatedFetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (res.ok) return res;
    if (attempt === 2) {
      const text = await res.text();
      throw new Error(text || `${res.status} ${res.statusText}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error("unreachable");
}

/** Bulk version of runMunicipalitySource above — one createJobsFromUrls
 * call with exactly the rows the caller decided to include (e.g. the
 * county's own plans only, or those plus companion documents too — the
 * caller picks the subset, this just runs it), reads which of THOSE urls
 * actually got a job vs. landed in createJobsFromUrls's own `errors` array
 * (a batch call can partially fail with an overall 200), then sends that
 * real per-row outcome to the backend in one call. Every row attempted
 * gets lastRunAt+lastRunStatus written, success or failure — a failed
 * attempt is recorded as "failed", not left blank and indistinguishable
 * from "never run". Passing ids rather than re-deriving "everything in
 * this county" server-side matters here specifically — it's what keeps
 * the two "run region" buttons from bookkeeping rows the other one didn't
 * actually trigger. Meaningful real cost (one real fetch+extraction per
 * municipality), so the UI confirms before calling this. */
export async function runMunicipalityRegion(
  county: string,
  rows: {
    id: string;
    url: string;
    pdfCacheUrl?: string | null;
    sha256?: string | null;
  }[],
): Promise<RunRegionResult> {
  const failedUrls = new Set<string>();
  if (rows.length > 0) {
    const hints = rows
      .map((r) => pdfCacheHintForRow(r))
      .filter((h): h is NonNullable<typeof h> => h != null);
    const result = await createJobsFromUrls({
      urls: rows.map((r) => r.url),
      autoApprove: false,
      forceReindex: false,
      readImages: true,
      // See runMunicipalitySource's own comment on this -- same reasoning,
      // "run it again" should actually fix a stale cached image
      // description, not replay it.
      forceRedescribeImages: true,
      callbackUrl: getClimatePlansPipelineWebhookUrl(),
      reportTypeSlug: CLIMATE_PLANS_PIPELINE_REPORT_TYPE_SLUG,
      ...(hints.length > 0 ? { pdfCacheHints: hints } : {}),
    });
    if (!Array.isArray(result) && result.errors) {
      for (const e of result.errors) failedUrls.add(e.url);
    }
  }

  const results = rows.map((r) => ({
    id: r.id,
    status: (failedUrls.has(r.url) ? "failed" : "started") as
      | "started"
      | "failed",
  }));

  const res = await postWithRetry(
    `${getClimatePlansPipelineApiUrl()}/municipality-sources/run-region`,
    { county, results },
  );
  return (await res.json()) as RunRegionResult;
}

/** The newest of the tab's own lastRunAt and the plan's latest step start,
 * so a row run by uploading a file still shows when it ran. */
export function lastRunTime(source: MunicipalitySource): string | null {
  const times = [source.lastRunAt, source.planLastRunAt].filter(
    (t): t is string => !!t,
  );
  if (times.length === 0) return null;
  return times.reduce((a, b) => (new Date(a) > new Date(b) ? a : b));
}
