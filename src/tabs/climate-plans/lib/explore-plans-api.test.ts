import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  EXPLORE_DETAIL_BATCH_SIZE,
  ExploreFetchError,
  exploreApiPlanToRecord,
  fetchExplorePlans,
} from "./explore-plans-api";
import type { ExploreApiPlanRow } from "./explore-plans-api";

vi.mock("@/lib/garbo-auth-fetch", () => ({
  garboAuthFetch: vi.fn(),
}));

vi.mock("@/config/api-env", () => ({
  getClimatePlansPipelineApiUrl: () => "https://climate-plans.test/api",
}));

import { garboAuthFetch } from "@/lib/garbo-auth-fetch";

const mockFetch = vi.mocked(garboAuthFetch);

function samplePlan(
  partial: Partial<ExploreApiPlanRow> = {},
): ExploreApiPlanRow {
  return {
    id: "plan-1",
    name: "Umeå",
    municipalityId: "muni-1",
    regionName: "Västerbotten",
    county: "Västerbottens län",
    status: "APPROVED",
    documentTitle: "Klimatplan",
    adoptedYear: 2021,
    adoptedAt: null,
    sourceUrl: "https://example.test/plan",
    markdownChars: 1000,
    companionReferenceCount: 0,
    commitmentCount: 1,
    commitmentSource: "pipeline-commitments",
    climateRelevantCommitmentCount: 1,
    climateCommitmentGroupCount: 1,
    adaptationCommitmentCount: 0,
    ownCommitmentCount: 1,
    measures: [
      {
        measure_text: "Buy electric buses",
        activity: "transport",
        activity_shift_score: 5,
        activity_shifts: [
          {
            activity: "mobility",
            shift_from: "diesel",
            shift_to: "ev",
            need: "mobility",
            type: "Type Shift",
            type_reasoning: "",
            score: 5,
            reasoning: "",
            transition_element_matches: [
              {
                stable_id: "bus",
                short_label: "T-1A1b-TE-1 - Electric buses",
                description: "",
                sector_path: "Transport > Mobility",
                match_confidence: "high",
                explicit: true,
              },
            ],
            transition_element_candidates: [],
          },
        ],
        intervention_who: "Tekniska nämnden",
        intervention_when: "2027",
        intervention_what: "fleet",
        intervention_how: "procurement",
        intervention_score: 5,
        intervention_reasoning: "",
        intervention_type: "direct",
      },
    ],
    dataSources: ["pipeline-measures", "pipeline-commitments"],
    ...partial,
  };
}

function meta(planCount: number) {
  return {
    status: "all",
    groupBy: "municipality",
    requireStep: "scoreMeasures",
    latestRunSemantics: "in-place-nested-tables",
    planCount,
    scannedPlanCount: planCount,
    readyPlanCount: planCount,
  };
}

describe("exploreApiPlanToRecord", () => {
  it("maps API rows into ExploreMunicipalityRecord with TEF hits", () => {
    const record = exploreApiPlanToRecord(samplePlan());
    expect(record.name).toBe("Umeå");
    expect(record.measures).toHaveLength(1);
    expect(record.tefHits).toHaveLength(1);
    expect(record.tefHits[0]?.explicit).toBe(true);
    expect(record.climateCommitmentGroupCount).toBe(1);
    expect(record.dataSources).toContain("pipeline-measures");
  });

  it("maps climateTargets into goals and KPI counts", () => {
    const record = exploreApiPlanToRecord(
      samplePlan({
        climateTargetCount: 1,
        quantifiedClimateTargetCount: 1,
        climateTargets: [
          {
            id: "ct1",
            text: "Reduce emissions 50% by 2030 vs 1990",
            historic: false,
            enablingTarget: false,
            climateTargetType: "ABSOLUTE",
            targetDirection: "REDUCE_BY",
            targetValue: 50,
            targetUnit: "%",
            intensityMetric: null,
            climateTargetYear: 2030,
            baseYear: 1990,
            baseYearSource: "STATED_FOR_TARGET",
            emissionsBoundary: "TERRITORIAL",
            targetSector: null,
            targetHorizon: "NEAR_TERM",
          },
        ],
      }),
    );
    expect(record.climateTargetCount).toBe(1);
    expect(record.quantifiedClimateTargetCount).toBe(1);
    expect(record.goals).toHaveLength(1);
    expect(record.goals[0]?.reductionPercent).toBe(50);
    expect(record.goals[0]?.scope).toBe("TERRITORIAL");
  });

  it("nulls climate commitment KPIs for measures-as-proxy and proxies count", () => {
    const record = exploreApiPlanToRecord(
      samplePlan({
        commitmentSource: "measures-as-proxy",
        commitmentCount: 0,
        climateRelevantCommitmentCount: 0,
        climateCommitmentGroupCount: 0,
        adaptationCommitmentCount: 0,
        ownCommitmentCount: 0,
        commitments: [],
      }),
    );
    expect(record.commitmentCount).toBe(1);
    expect(record.commitmentSource).toBe("measures-as-proxy");
    expect(record.climateRelevantCommitmentCount).toBeNull();
    expect(record.climateCommitmentGroupCount).toBeNull();
    expect(record.adaptationCommitmentCount).toBeNull();
    expect(record.ownCommitmentCount).toBeNull();
  });
});

describe("fetchExplorePlans", () => {
  beforeEach(() => {
    mockFetch.mockReset();
  });

  it("loads index then detail batches", async () => {
    const ids = Array.from(
      { length: EXPLORE_DETAIL_BATCH_SIZE + 2 },
      (_, i) => `plan-${i}`,
    );
    mockFetch.mockImplementation(async (url: string) => {
      const u = new URL(url);
      if (u.searchParams.get("fields") === "index") {
        return new Response(
          JSON.stringify({
            meta: meta(ids.length),
            planIds: ids,
            plans: [],
          }),
          { status: 200 },
        );
      }
      const batchIds = (u.searchParams.get("ids") ?? "").split(",");
      return new Response(
        JSON.stringify({
          meta: meta(ids.length),
          planIds: ids,
          plans: batchIds.map((id) => samplePlan({ id, name: id })),
        }),
        { status: 200 },
      );
    });

    const result = await fetchExplorePlans({ status: "all" });
    expect(result?.plans).toHaveLength(ids.length);
    expect(
      mockFetch.mock.calls.some((c) => String(c[0]).includes("fields=index")),
    ).toBe(true);
    expect(
      mockFetch.mock.calls.some((c) => String(c[0]).includes("ids=")),
    ).toBe(true);
  });

  it("uses old-API full payload when planIds is absent", async () => {
    mockFetch.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          meta: meta(1),
          plans: [samplePlan()],
        }),
        { status: 200 },
      ),
    );
    const result = await fetchExplorePlans({ status: "all" });
    expect(result?.plans).toHaveLength(1);
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it("returns null on index HTTP failure without one-shot follow-up", async () => {
    mockFetch.mockResolvedValueOnce(
      new Response(JSON.stringify({ error: "boom" }), { status: 503 }),
    );
    const result = await fetchExplorePlans({ status: "all" });
    expect(result).toBeNull();
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it("throws ExploreFetchError when a detail batch stays incomplete", async () => {
    mockFetch.mockImplementation(async (url: string) => {
      const u = new URL(url);
      if (u.searchParams.get("fields") === "index") {
        return new Response(
          JSON.stringify({
            meta: meta(2),
            planIds: ["a", "b"],
            plans: [],
          }),
          { status: 200 },
        );
      }
      // Missing plan b every time (including retries).
      return new Response(
        JSON.stringify({
          meta: meta(2),
          planIds: ["a", "b"],
          plans: [samplePlan({ id: "a", name: "a" })],
        }),
        { status: 200 },
      );
    });

    await expect(fetchExplorePlans({ status: "all" })).rejects.toBeInstanceOf(
      ExploreFetchError,
    );
  });

  it("throws ExploreFetchError on 409 eligibility conflict", async () => {
    mockFetch.mockImplementation(async (url: string) => {
      const u = new URL(url);
      if (u.searchParams.get("fields") === "index") {
        return new Response(
          JSON.stringify({
            meta: meta(1),
            planIds: ["a"],
            plans: [],
          }),
          { status: 200 },
        );
      }
      return new Response(JSON.stringify({ error: "no longer eligible" }), {
        status: 409,
      });
    });

    await expect(fetchExplorePlans({ status: "all" })).rejects.toThrow(
      /no longer eligible/,
    );
  });
});
