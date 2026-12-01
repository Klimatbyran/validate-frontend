import {
  getClimatePlansPipelineApiUrl,
  getUnearthApiBaseUrl,
} from "@/config/api-env";
import { garboAuthFetch } from "@/lib/garbo-auth-fetch";
import { fetchPipelineMeasures } from "./pipeline-measures";
import { exploreApiPlanToRecord, fetchExplorePlans } from "./explore-plans-api";
import type { Measure, MunicipalityMeasures } from "./measures-types";
import type {
  ExploreDataSource,
  ExploreDataset,
  ExploreMunicipalityRecord,
  PipelineCommitment,
  SectorYearEmissions,
} from "./explore-types";
import {
  collectTefHits,
  countAdaptationCommitments,
  countClimateCommitmentGroups,
  countClimateRelevantCommitments,
  countOwnCommitments,
} from "./explore-aggregates";
import {
  climateTargetToGoal,
  type ExploreApiClimateTarget,
} from "./explore-plans-api";
import {
  foldPlaceName,
  lookupByFoldedName,
  namesMatch,
} from "./municipality-names";

interface MunicipalitySourceRow {
  municipality: string;
  county: string;
  url: string | null;
  adoptedYear: number | null;
  planName: string | null;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object"
    ? (value as Record<string, unknown>)
    : null;
}

function emptyRecord(id: string, name: string): ExploreMunicipalityRecord {
  return {
    id,
    name,
    regionName: null,
    measures: [],
    commitmentCount: 0,
    commitmentSource: "measures-as-proxy",
    climateRelevantCommitmentCount: null,
    climateCommitmentGroupCount: null,
    adaptationCommitmentCount: null,
    ownCommitmentCount: null,
    companionReferenceCount: null,
    climateTargetCount: null,
    quantifiedClimateTargetCount: null,
    markdownChars: null,
    tefHits: [],
    goals: [],
    documentTitle: null,
    adoptedYear: null,
    sourceUrl: null,
    county: null,
    dataSources: [],
  };
}

function upsert(
  byKey: Map<string, ExploreMunicipalityRecord>,
  name: string,
  idHint: string,
): ExploreMunicipalityRecord {
  const existing = lookupByFoldedName(
    [...byKey.values()],
    (row) => row.name,
    name,
  );
  if (existing) return existing;
  const record = emptyRecord(idHint, name);
  byKey.set(foldPlaceName(name) || idHint, record);
  return record;
}

function addSource(
  record: ExploreMunicipalityRecord,
  source: ExploreDataSource,
) {
  if (!record.dataSources.includes(source)) record.dataSources.push(source);
}

/** Shape of GET /plans/:id used by loadPipelineExtras (detail, not list). */
interface PipelinePlanListItem {
  id: string;
  extractedMunicipalityName: string | null;
  municipality: { id: string; name: string } | null;
  markdown?: string | null;
  documentReferences?: Array<{
    id: string;
    groupId?: string | null;
    relationship: string;
  }>;
  commitments?: Array<{
    id?: string;
    text: string;
    climateRelevant: boolean | null;
    actionable?: boolean | null;
    similarGroupId?: string | null;
    adaptation?: boolean | null;
    originatesFrom?: string[] | null;
    historic?: boolean | null;
    climateTarget?: boolean | null;
    enablingTarget?: boolean | null;
    climateTargetType?: ExploreApiClimateTarget["climateTargetType"];
    targetDirection?: ExploreApiClimateTarget["targetDirection"];
    targetValue?: number | null;
    targetUnit?: string | null;
    intensityMetric?: string | null;
    climateTargetYear?: number | null;
    baseYear?: number | null;
    baseYearSource?: string | null;
    emissionsBoundary?: ExploreApiClimateTarget["emissionsBoundary"];
    targetSector?: string | null;
    targetHorizon?: ExploreApiClimateTarget["targetHorizon"];
  }>;
}

/** Deduped companion refs from plan detail. Null when the field was not loaded. */
function companionRefCount(extra: PipelinePlanListItem): number | null {
  if (!Array.isArray(extra.documentReferences)) return null;
  const companions = extra.documentReferences.filter(
    (r) => r.relationship === "companion",
  );
  return new Set(companions.map((r) => r.groupId ?? r.id)).size;
}

async function loadPipelineExtras(): Promise<PipelinePlanListItem[]> {
  const base = getClimatePlansPipelineApiUrl();
  try {
    // Climate-plans GETs require staff JWT (B2); use Bearer like other staff APIs.
    const res = await garboAuthFetch(`${base}/plans`);
    if (!res.ok) return [];
    const plans = (await res.json()) as PipelinePlanListItem[];
    const details = await Promise.all(
      plans.map(async (plan) => {
        const detailRes = await garboAuthFetch(`${base}/plans/${plan.id}`);
        if (!detailRes.ok) return null;
        return (await detailRes.json()) as PipelinePlanListItem;
      }),
    );
    return details.filter((d): d is PipelinePlanListItem => d != null);
  } catch {
    return [];
  }
}

async function loadMunicipalitySources(): Promise<MunicipalitySourceRow[]> {
  try {
    const res = await fetch(
      `${getClimatePlansPipelineApiUrl()}/municipality-sources`,
    );
    if (!res.ok) return [];
    return (await res.json()) as MunicipalitySourceRow[];
  } catch {
    return [];
  }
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

function applyMeasures(
  record: ExploreMunicipalityRecord,
  measures: Measure[],
  source: ExploreDataSource,
) {
  if (measures.length === 0) return;
  record.measures = measures;
  record.tefHits = collectTefHits(measures);
  if (record.commitmentCount === 0) {
    record.commitmentCount = new Set(measures.map((m) => m.measure_text)).size;
    record.commitmentSource = "measures-as-proxy";
  }
  addSource(record, source);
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
  // ExploreFetchError from a mid-batch failure must propagate — do not treat
  // it as "unavailable" (that would fall back to legacy N+1 and can OOM).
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

/** Legacy N+1 over GET /plans + /plans/:id — kept as rollout fallback. */
async function loadExploreDatasetLegacy(): Promise<ExploreDataset> {
  const [pipelineMeasures, pipelineExtras, sources] = await Promise.all([
    fetchPipelineMeasures(),
    loadPipelineExtras(),
    loadMunicipalitySources(),
  ]);

  const byKey = new Map<string, ExploreMunicipalityRecord>();
  const measuresOnly: MunicipalityMeasures[] = [...pipelineMeasures];

  for (const row of pipelineMeasures) {
    const record = upsert(byKey, row.name, row.id);
    applyMeasures(record, row.measures, "pipeline-measures");
  }

  // pipelineExtras preserves GET /plans order (newest first). First write
  // wins so an older sibling plan for the same municipality cannot overwrite
  // the newest plan's companions / commitments / markdown.
  for (const extra of pipelineExtras) {
    const name = extra.municipality?.name ?? extra.extractedMunicipalityName;
    if (!name) continue;
    const record = upsert(byKey, name, extra.id);
    if (
      record.markdownChars == null &&
      typeof extra.markdown === "string" &&
      extra.markdown.length > 0
    ) {
      record.markdownChars = extra.markdown.length;
      addSource(record, "pipeline-markdown");
    }
    if (record.companionReferenceCount == null) {
      const companions = companionRefCount(extra);
      if (companions != null) record.companionReferenceCount = companions;
    }
    if (
      record.commitmentSource !== "pipeline-commitments" &&
      Array.isArray(extra.commitments) &&
      extra.commitments.length > 0
    ) {
      const unique = new Set(extra.commitments.map((c) => c.text));
      const pipelineCommitments: PipelineCommitment[] = extra.commitments.map(
        (c) => ({
          text: c.text,
          climateRelevant: c.climateRelevant,
          actionable: c.actionable ?? null,
          similarGroupId: c.similarGroupId ?? null,
          adaptation: c.adaptation ?? null,
          originatesFrom: Array.isArray(c.originatesFrom)
            ? c.originatesFrom
            : [],
        }),
      );
      record.commitmentCount = unique.size;
      record.commitmentSource = "pipeline-commitments";
      record.climateRelevantCommitmentCount =
        countClimateRelevantCommitments(pipelineCommitments);
      record.climateCommitmentGroupCount =
        countClimateCommitmentGroups(pipelineCommitments);
      record.adaptationCommitmentCount =
        countAdaptationCommitments(pipelineCommitments);
      record.ownCommitmentCount = countOwnCommitments(pipelineCommitments);
      const climateTargetRows = extra.commitments.filter(
        (c) => c.climateTarget === true,
      );
      const classified = extra.commitments.some((c) => c.climateTarget != null);
      if (classified) {
        const apiTargets: ExploreApiClimateTarget[] = climateTargetRows.map(
          (c, index) => ({
            id: c.id ?? `${extra.id}-target-${index}`,
            text: c.text,
            historic: c.historic ?? null,
            enablingTarget: c.enablingTarget ?? null,
            climateTargetType: c.climateTargetType ?? null,
            targetDirection: c.targetDirection ?? null,
            targetValue: c.targetValue ?? null,
            targetUnit: c.targetUnit ?? null,
            intensityMetric: c.intensityMetric ?? null,
            climateTargetYear: c.climateTargetYear ?? null,
            baseYear: c.baseYear ?? null,
            baseYearSource: c.baseYearSource ?? null,
            emissionsBoundary: c.emissionsBoundary ?? null,
            targetSector: c.targetSector ?? null,
            targetHorizon: c.targetHorizon ?? null,
          }),
        );
        record.goals = apiTargets.map(climateTargetToGoal);
        record.climateTargetCount = apiTargets.length;
        record.quantifiedClimateTargetCount = record.goals.filter(
          (g) => g.reductionPercent != null && g.targetYear != null,
        ).length;
      }
      addSource(record, "pipeline-commitments");
    }
  }

  for (const source of sources) {
    const record = lookupByFoldedName(
      [...byKey.values()],
      (row) => row.name,
      source.municipality,
    );
    if (!record) continue;
    record.county = source.county;
    record.regionName = source.county.replace(/\s+län$/i, "");
    record.sourceUrl = source.url;
    if (source.adoptedYear != null) record.adoptedYear = source.adoptedYear;
    if (source.planName && !record.documentTitle)
      record.documentTitle = source.planName;
    addSource(record, "municipality-sources");
  }

  const municipalities = [...byKey.values()].sort((a, b) =>
    a.name.localeCompare(b.name, "sv"),
  );
  const withEmissions = await attachSectorEmissions(municipalities);
  return {
    municipalities: withEmissions.municipalities,
    measuresOnly,
    sectorEmissions: withEmissions.sectorEmissions,
    sectorEmissionsError: withEmissions.sectorEmissionsError,
  };
}

export async function loadExploreDataset(): Promise<ExploreDataset> {
  // ExploreFetchError from mid-batch failures propagates to the UI — do not
  // catch it here (legacy N+1 would recreate the API memory spike).
  const fromAggregate = await loadExploreDatasetFromAggregate();
  if (fromAggregate) return fromAggregate;
  console.warn(
    "[explore-dataset] GET /explore/plans unavailable — falling back to legacy N+1 plan fetch",
  );
  return loadExploreDatasetLegacy();
}
