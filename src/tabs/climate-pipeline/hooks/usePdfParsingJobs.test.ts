import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const fetchMock = vi.fn();
vi.mock("@/lib/garbo-auth-fetch", () => ({
  garboAuthFetch: (...args: unknown[]) => fetchMock(...args),
}));
vi.mock("@/config/api-env", () => ({
  getPipelineUrl: (path: string) => `https://pipeline.test${path}`,
}));

import {
  MAX_EMPTY_POLLS,
  POLL_MS,
  usePdfParsingJobs,
} from "./usePdfParsingJobs";

const respond = (jobs: unknown[]) =>
  Promise.resolve({ ok: true, json: () => Promise.resolve(jobs) });

const job = (queue: string, extra: Record<string, unknown> = {}) => ({
  name: queue,
  queue,
  timestamp: 1,
  attemptsMade: 1,
  ...extra,
});

// Advances one poll interval and lets the fetch's promise chain settle.
async function tick(times = 1) {
  for (let i = 0; i < times; i++) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(POLL_MS);
    });
  }
}

function setHidden(hidden: boolean) {
  Object.defineProperty(document, "hidden", {
    configurable: true,
    get: () => hidden,
  });
  document.dispatchEvent(new Event("visibilitychange"));
}

describe("usePdfParsingJobs polling", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    fetchMock.mockReset();
    setHidden(false);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("keeps polling while the run's job hasn't shown up yet, then stops once it settles", async () => {
    fetchMock
      .mockImplementationOnce(() => respond([]))
      .mockImplementationOnce(() => respond([job("parsePdf")]))
      .mockImplementation(() => respond([job("parsePdf", { finishedOn: 2 })]));
    renderHook(() => usePdfParsingJobs("thread-1"));
    await tick(); // mount fetch was empty -> keeps polling
    await tick(); // completed -> settled
    const calls = fetchMock.mock.calls.length;
    await tick(5);
    expect(fetchMock.mock.calls.length).toBe(calls);
  });

  it("gives up after MAX_EMPTY_POLLS empty answers (jobs pruned from Redis)", async () => {
    fetchMock.mockImplementation(() => respond([]));
    renderHook(() => usePdfParsingJobs("thread-pruned"));
    await tick(MAX_EMPTY_POLLS + 5);
    // the mount fetch plus polls until the cap -- never past it
    expect(fetchMock.mock.calls.length).toBe(MAX_EMPTY_POLLS);
    await tick(20);
    expect(fetchMock.mock.calls.length).toBe(MAX_EMPTY_POLLS);
  });

  it("counts failed requests toward the cap too", async () => {
    fetchMock.mockImplementation(() =>
      Promise.resolve({ ok: false, status: 502, statusText: "Bad Gateway" }),
    );
    renderHook(() => usePdfParsingJobs("thread-err"));
    await tick(MAX_EMPTY_POLLS + 5);
    expect(fetchMock.mock.calls.length).toBe(MAX_EMPTY_POLLS);
  });

  it("fetches once but never polls when the plan's pipeline already started", async () => {
    fetchMock.mockImplementation(() => respond([]));
    renderHook(() =>
      usePdfParsingJobs("thread-done", { pipelineStarted: true }),
    );
    await tick(10);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("pauses while the browser tab is hidden and resumes when shown", async () => {
    fetchMock.mockImplementation(() => respond([job("parsePdf")]));
    renderHook(() => usePdfParsingJobs("thread-live"));
    await tick(2);
    const beforeHide = fetchMock.mock.calls.length;
    await act(async () => setHidden(true));
    await tick(5);
    expect(fetchMock.mock.calls.length).toBe(beforeHide);
    await act(async () => setHidden(false));
    await tick(1);
    expect(fetchMock.mock.calls.length).toBe(beforeHide + 1);
  });

  it("does nothing without a threadId", async () => {
    renderHook(() => usePdfParsingJobs(null));
    await tick(5);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
