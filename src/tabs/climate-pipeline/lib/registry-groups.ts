import type { MunicipalitySource } from "../hooks/useMunicipalitySources";

type Row = Pick<
  MunicipalitySource,
  | "id"
  | "municipality"
  | "url"
  | "adoptedYear"
  | "source"
  | "websitePrimary"
  | "documentTitle"
  | "createdAt"
  | "updatedAt"
>;

/** The row Klimatkollen's website shows for a municipality -- same rule as
 * climate-plans-pipeline's pickPrimaryFromGroup (municipalitySourcePrimary.ts):
 * the Website override, else the newest adoptedYear among rows with a url
 * (seed first on a tie, then the latest edit). Null when no row has a url
 * and none is overridden: the website then has no plan to show. */
export function pickWebsitePlan<T extends Row>(group: T[]): T | null {
  const override = group.find((r) => r.websitePrimary);
  if (override) return override;
  const withUrl = group.filter((r) => Boolean(r.url?.trim()));
  if (withUrl.length === 0) return null;
  return [...withUrl].sort((a, b) => {
    const ya = a.adoptedYear;
    const yb = b.adoptedYear;
    if (ya != null && yb != null && ya !== yb) return yb - ya;
    if (ya != null && yb == null) return -1;
    if (ya == null && yb != null) return 1;
    const sa = a.source === "seed" ? 0 : 1;
    const sb = b.source === "seed" ? 0 : 1;
    if (sa !== sb) return sa - sb;
    return b.updatedAt.localeCompare(a.updatedAt);
  })[0]!;
}

const SOURCE_ORDER: Record<Row["source"], number> = {
  seed: 0,
  companion: 1,
  manual: 2,
};

const bySourceThenCreated = (a: Row, b: Row) =>
  SOURCE_ORDER[a.source] - SOURCE_ORDER[b.source] ||
  a.createdAt.localeCompare(b.createdAt);

export interface RegistryGroup<T extends Row> {
  municipality: string;
  /** Shown on the municipality's own line. */
  head: T;
  /** True when head is the row the website shows (see pickWebsitePlan). */
  headIsWebsitePlan: boolean;
  /** Indented under the head, always visible. */
  current: T[];
  /** Plans for an older year than the head -- an earlier version the
   * head replaced. Collapsed under "Earlier plans". */
  earlier: T[];
}

/** Groups registry rows per municipality and decides each group's layout.
 *
 * The head is the website's plan for the municipality, so a newer plan
 * added next to the original (seed) row takes over the main line and the
 * seed moves under "Earlier plans" -- instead of whichever row the API
 * happened to list first. Without a website plan (no row has a url) the
 * seed is the head.
 *
 * `allRows` decides the head (and the "on the website" mark) per
 * municipality even while a filter hides some rows; `visibleRows` is what
 * actually gets laid out. Municipalities keep the order they first appear
 * in `visibleRows` (the API sorts by municipality).
 *
 * Earlier plans: seed or manual rows with a year older than the head's.
 * Companion documents (found in a plan by the pipeline) always stay
 * visible -- they're a plan's attachments, not an older version of it. A
 * manual row is treated the same as a plan here, so an older document
 * added by hand also lands under "Earlier plans": the registry has no
 * field yet that says whether a document is a plan or an attachment. */
export function groupRegistryRows<T extends Row>(
  visibleRows: T[],
  allRows: T[] = visibleRows,
): RegistryGroup<T>[] {
  const websitePlanByMunicipality = new Map<string, T | null>();
  const allByMunicipality = new Map<string, T[]>();
  for (const row of allRows) {
    const list = allByMunicipality.get(row.municipality) ?? [];
    list.push(row);
    allByMunicipality.set(row.municipality, list);
  }
  for (const [municipality, rows] of allByMunicipality) {
    websitePlanByMunicipality.set(municipality, pickWebsitePlan(rows));
  }

  const visibleByMunicipality = new Map<string, T[]>();
  for (const row of visibleRows) {
    const list = visibleByMunicipality.get(row.municipality) ?? [];
    list.push(row);
    visibleByMunicipality.set(row.municipality, list);
  }

  const groups: RegistryGroup<T>[] = [];
  for (const [municipality, rows] of visibleByMunicipality) {
    const websitePlan = websitePlanByMunicipality.get(municipality) ?? null;
    const sorted = [...rows].sort(bySourceThenCreated);
    const head =
      (websitePlan && sorted.find((r) => r.id === websitePlan.id)) ??
      sorted.find((r) => r.source === "seed" && r.documentTitle == null) ??
      sorted[0]!;
    const headYear = head.adoptedYear;
    const current: T[] = [];
    const earlier: T[] = [];
    for (const row of sorted) {
      if (row.id === head.id) continue;
      const isOlderPlan =
        row.source !== "companion" &&
        headYear != null &&
        row.adoptedYear != null &&
        row.adoptedYear < headYear;
      (isOlderPlan ? earlier : current).push(row);
    }
    earlier.sort(
      (a, b) =>
        (b.adoptedYear ?? 0) - (a.adoptedYear ?? 0) ||
        a.createdAt.localeCompare(b.createdAt),
    );
    groups.push({
      municipality,
      head,
      headIsWebsitePlan: websitePlan?.id === head.id,
      current,
      earlier,
    });
  }
  return groups;
}

/** One row per municipality that the "run the region's plans" button
 * starts: the website plan when there is one (so a newer version is run
 * instead of the original it replaced), else the seed. Only rows with a
 * url can run. */
export function currentPlanRows<T extends Row>(rows: T[]): T[] {
  return groupRegistryRows(rows)
    .map((g) => g.head)
    .filter((r) => Boolean(r.url));
}

/** Ids of the rows that sit under a municipality's "Earlier plans": older
 * versions a newer plan has replaced. They need no run, and a link that
 * has since died (an old plan taken offline) is no problem, so "Needs
 * attention" skips them. Decided on all rows, so a filter that hides the
 * newer plan can't bring an earlier one back. */
export function earlierPlanIds<T extends Row>(allRows: T[]): Set<string> {
  return new Set(
    groupRegistryRows(allRows).flatMap((g) => g.earlier.map((r) => r.id)),
  );
}
