import { getUnearthApiBaseUrl } from "@/config/api-env";
import { exploreApiPlanToRecord, fetchExplorePlans } from "./explore-plans-api";
import type { MunicipalityMeasures } from "./measures-types";
import type {
  ExploreDataSource,
  ExploreDataset,
  ExploreMunicipalityRecord,
  SectorYearEmissions,
} from "./explore-types";
import { namesMatch } from "./municipality-names";

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object"
    ? (value as Record<string, unknown>)
    : null;
}

function addSource(
  record: ExploreMunicipalityRecord,
  source: ExploreDataSource,
) {
  if (!record.dataSources.includes(source)) record.dataSources.push(source);
}

function parseSectorEmissionsPayload(
  raw: unknown,
  name: string,
): SectorYearEmissions | null {
  const root = asRecord(raw);
  const sectors = asRecord(root?.sectors) ?? asRecord(raw);
  if (!sectors) return null;
  const byYear: Record<string, Record<string, number>> = {};
  const keys = Object.keys(sectors);
  const yearLike =
    keys.filter((k) => /^\d{4}$/.test(k)).length >= keys.length / 2;

  if (yearLike) {
    for (const [year, inner] of Object.entries(sectors)) {
      const innerRec = asRecord(inner);
      if (!innerRec) continue;
      byYear[year] = {};
      for (const [sector, value] of Object.entries(innerRec)) {
        if (typeof value === "number") byYear[year][sector] = value;
      }
    }
  } else {
    for (const [sector, inner] of Object.entries(sectors)) {
      const innerRec = asRecord(inner);
      if (!innerRec) continue;
      for (const [year, value] of Object.entries(innerRec)) {
        if (typeof value !== "number") continue;
        byYear[year] ??= {};
        byYear[year][sector] = value;
      }
    }
  }

  if (Object.keys(byYear).length === 0) return null;
  return { municipalityName: name, byYear };
}

async function loadSectorEmissions(
  names: string[],
): Promise<{ rows: SectorYearEmissions[]; error: string | null }> {
  const unique = [...new Set(names.filter(Boolean))];
  if (unique.length === 0) return { rows: [], error: null };
  const base = getUnearthApiBaseUrl();
  const rows: SectorYearEmissions[] = [];
  let error: string | null = null;
  await Promise.all(
    unique.map(async (name) => {
      try {
        const res = await fetch(
          `${base}/municipalities/${encodeURIComponent(name)}/sector-emissions`,
        );
        if (!res.ok) {
          if (res.status !== 404)
            error = `${res.status} loading sector emissions`;
          return;
        }
        const parsed = parseSectorEmissionsPayload(await res.json(), name);
        if (parsed) rows.push(parsed);
      } catch (err) {
        error =
          err instanceof Error ? err.message : "Sector emissions unreachable";
      }
    }),
  );
  return { rows, error };
}

async function attachSectorEmissions(
  municipalities: ExploreMunicipalityRecord[],
): Promise<{
  municipalities: ExploreMunicipalityRecord[];
  sectorEmissions: SectorYearEmissions[];
  sectorEmissionsError: string | null;
}> {
  const namesForEmissions = municipalities
    .filter(
      (m) =>
        m.measures.length > 0 || m.commitmentCount > 0 || m.tefHits.length > 0,
    )
    .map((m) => m.name);
  const { rows: sectorEmissions, error: sectorEmissionsError } =
    await loadSectorEmissions(namesForEmissions);
  if (sectorEmissions.length > 0) {
    for (const record of municipalities) {
      if (
        sectorEmissions.some((row) =>
          namesMatch(row.municipalityName, record.name),
        )
      ) {
        addSource(record, "unearth-sector-emissions");
      }
    }
  }
  return { municipalities, sectorEmissions, sectorEmissionsError };
}

/**
 * Preferred path: climate-plans-pipeline GET /explore/plans (one row per
 * municipality = newest ClimatePlan with completed scoreMeasures; nested
 * tables are current DB state / latest in-place rerun).
 */
async function loadExploreDatasetFromAggregate(): Promise<ExploreDataset | null> {
  // Match prior Explore behaviour: any non-rejected scored plan, not only
  // APPROVED (internal Validate still needs PENDING_APPROVAL extracts).
  // ExploreFetchError from a mid-batch failure propagates to the UI.
  const payload = await fetchExplorePlans({
    status: "all",
    groupBy: "municipality",
    requireStep: "scoreMeasures",
  });
  if (!payload) return null;

  const municipalities = payload.plans
    .filter((p) => p.status !== "REJECTED")
    .map(exploreApiPlanToRecord)
    .sort((a, b) => a.name.localeCompare(b.name, "sv"));
  const measuresOnly: MunicipalityMeasures[] = municipalities.map((m) => ({
    id: m.id,
    name: m.name,
    measures: m.measures,
  }));
  const withEmissions = await attachSectorEmissions(municipalities);
  return {
    municipalities: withEmissions.municipalities,
    measuresOnly,
    sectorEmissions: withEmissions.sectorEmissions,
    sectorEmissionsError: withEmissions.sectorEmissionsError,
  };
}

export async function loadExploreDataset(): Promise<ExploreDataset> {
  // No fallback to the old per-plan loader (GET /plans/:id for every plan
  // at once): it ran exactly when the index request failed -- usually
  // because the API was down or restarting -- and its unbounded fan-out
  // then ran the restarted API out of heap again, so one bad load turned
  // into a crash loop. A failed index is shown as an error instead.
  const fromAggregate = await loadExploreDatasetFromAggregate();
  if (fromAggregate) return fromAggregate;
  throw new Error(
    "Could not load Explore data from climate-plans-pipeline (GET /explore/plans failed). Try again in a minute.",
  );
}
