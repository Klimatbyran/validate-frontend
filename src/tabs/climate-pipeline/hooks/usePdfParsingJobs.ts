import { useState, useEffect, useCallback } from "react";
import { getPipelineUrl } from "@/config/api-env";
import { garboAuthFetch } from "@/lib/garbo-auth-fetch";
import type { QueueJob, SwimlaneStatusType } from "@/lib/types";

/** Garbo queue names for the two PDF-parsing steps — same ones jobbstatus
 * groups under its "preprocessing" pipeline step (workflow-config.ts). */
export const PDF_PARSING_QUEUES = ["parsePdf", "doclingParsePDF"] as const;

/** Shape returned by pipeline-api's GET /processes/:id/pdf-parsing —
 * baseJobSchema, not the full BullMQ Job shape (see JobDetailsDialog,
 * which re-fetches full detail once opened). */
export interface PdfParsingJob {
  id?: string;
  name: string;
  timestamp: number;
  processedOn?: number;
  finishedOn?: number;
  progress?: number;
  attemptsMade: number;
  failedReason?: string;
  stacktrace?: string[];
  queue: string;
  data?: Record<string, unknown>;
}

export function derivePdfJobStatus(job: PdfParsingJob): SwimlaneStatusType {
  if (job.failedReason) return "failed";
  if (job.finishedOn) return "completed";
  if (job.processedOn) return "processing";
  return "waiting";
}

/** BullMQ status vocabulary ("failed"/"completed"/"active"/"waiting"), as
 * opposed to derivePdfJobStatus's SwimlaneStatusType — JobDetailsDialog and
 * its children (ErrorSection, the retry button) key error display and
 * retry off job.status/job.isFailed using these exact strings. */
function deriveBullMQStatus(job: PdfParsingJob): string {
  if (job.failedReason) return "failed";
  if (job.finishedOn) return "completed";
  if (job.processedOn) return "active";
  return "waiting";
}

/** Builds a placeholder QueueJob from the lean baseJobSchema shape so it
 * can be handed to JobDetailsDialog — that dialog immediately re-fetches
 * the full job via GET /queues/{queueId}/{id} once opened, so most of this
 * only needs to satisfy the type and render a reasonable header until
 * then. status/isFailed are the exception: the full-detail refetch's
 * response (pipeline-api's DataJob/baseJobSchema) doesn't carry isFailed
 * either, so retry and error display would stay broken even after that
 * resolves unless they're set correctly here. */
export function toQueueJobPlaceholder(job: PdfParsingJob): QueueJob {
  return {
    id: job.id ?? "",
    name: job.name,
    timestamp: job.timestamp,
    processedOn: job.processedOn,
    finishedOn: job.finishedOn,
    progress: job.progress,
    attempts: job.attemptsMade,
    stacktrace: job.stacktrace ?? [],
    opts: { attempts: job.attemptsMade },
    data: job.data ?? {},
    parent: undefined,
    queueId: job.queue,
    failedReason: job.failedReason,
    status: deriveBullMQStatus(job),
    isFailed: Boolean(job.failedReason),
  };
}

export const POLL_MS = 5000;

/** Consecutive empty (or failed) answers after which polling gives up:
 * ~2 minutes at POLL_MS. A run that was just started gets its PDF job
 * queued within seconds, so a longer run of empty answers means there is
 * nothing to wait for -- typically the run's jobs were already pruned from
 * Redis by pipeline-api's retention, and they will never come back. */
export const MAX_EMPTY_POLLS = 24;

export interface UsePdfParsingJobsOptions {
  /** The plan's own pipeline has already started (it has pipelineSteps), so
   * PDF parsing is necessarily over: fetch once for the pills, never poll. */
  pipelineStarted?: boolean;
}

/** Latest job per PDF-parsing queue for a given garbo threadId.
 *
 * Polls every 5s while a run is in flight: the municipality-sources
 * registry's Run button puts people on this tab from the moment a run
 * starts, when the PDF job may not even be queued yet -- so an empty first
 * answer must keep polling until the job shows up, or the pills stay on
 * "waiting" although the job finished seconds later.
 *
 * Polling stops once every job has completed or failed, once the plan's
 * pipeline has started (see UsePdfParsingJobsOptions), or after
 * MAX_EMPTY_POLLS empty answers in a row. That last stop matters: every
 * row of the Climate pipeline tab runs this hook, and for older plans the
 * garbo jobs have been pruned, so the answer stays empty forever. Without
 * the cap each such row polled every 5s for as long as the tab stayed open
 * -- and each poll makes pipeline-api read every job in the PDF queues
 * from Redis, which on 2026-12-09 meant ~100 GB/h out of Redis and a Redis
 * that the node OOM-killed over and over. Polling also pauses while the
 * browser tab is hidden. */
export function usePdfParsingJobs(
  threadId: string | null | undefined,
  { pipelineStarted = false }: UsePdfParsingJobsOptions = {},
) {
  const [jobsByQueue, setJobsByQueue] = useState<Map<string, PdfParsingJob>>(
    new Map(),
  );
  const [isLoading, setIsLoading] = useState(false);
  const [emptyPolls, setEmptyPolls] = useState(0);
  const [isPageVisible, setIsPageVisible] = useState(
    () => typeof document === "undefined" || !document.hidden,
  );

  const fetchJobs = useCallback(async () => {
    if (!threadId) {
      setJobsByQueue(new Map());
      return;
    }
    setIsLoading(true);
    try {
      const res = await garboAuthFetch(
        getPipelineUrl(
          `/processes/${encodeURIComponent(threadId)}/pdf-parsing`,
        ),
      );
      if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
      const jobs = (await res.json()) as PdfParsingJob[];
      const latestByQueue = new Map<string, PdfParsingJob>();
      for (const job of jobs) {
        const existing = latestByQueue.get(job.queue);
        if (!existing || job.timestamp > existing.timestamp) {
          latestByQueue.set(job.queue, job);
        }
      }
      setJobsByQueue(latestByQueue);
      setEmptyPolls((n) => (latestByQueue.size === 0 ? n + 1 : 0));
    } catch {
      setJobsByQueue(new Map());
      setEmptyPolls((n) => n + 1);
    } finally {
      setIsLoading(false);
    }
  }, [threadId]);

  useEffect(() => {
    setEmptyPolls(0);
    fetchJobs();
  }, [fetchJobs]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const onChange = () => setIsPageVisible(!document.hidden);
    document.addEventListener("visibilitychange", onChange);
    return () => document.removeEventListener("visibilitychange", onChange);
  }, []);

  const isSettled =
    jobsByQueue.size > 0 &&
    [...jobsByQueue.values()].every(
      (job) =>
        derivePdfJobStatus(job) === "completed" ||
        derivePdfJobStatus(job) === "failed",
    );
  const gaveUp = emptyPolls >= MAX_EMPTY_POLLS;
  const shouldPoll =
    Boolean(threadId) &&
    !isSettled &&
    !pipelineStarted &&
    !gaveUp &&
    isPageVisible;

  useEffect(() => {
    if (!shouldPoll) return;
    const timer = window.setInterval(fetchJobs, POLL_MS);
    return () => window.clearInterval(timer);
  }, [shouldPoll, fetchJobs]);

  return { jobsByQueue, isLoading, refresh: fetchJobs };
}
