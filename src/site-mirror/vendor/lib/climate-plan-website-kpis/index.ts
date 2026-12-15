// @ts-nocheck -- copied from Klimatbyran/frontend by scripts/sync-site-mirror.mjs
export type {
  ClimatePlanClarityTransition,
  ClimatePlanContent,
  ClimatePlanSectorId,
  ClimatePlanSectorRow,
  ClimatePlanWebsiteKpiOverview,
  ClimatePlanTargets,
  ClimatePlanWebsiteKpiPlace,
  EmissionsVsActionsRow,
} from "./types";
export {
  climatePlanSectorLabelKey,
  climatePlanWebsiteKpiPlaceFromContent,
  emissionsVsActionsRows,
  groupCatalogueMeasuresBySector,
  slotFilled,
} from "./content";
export type { CatalogueSectorId, ClimatePlanCatalogueMeasure } from "./content";
export { climatePlanWebsiteKpiOverview } from "./rollup";
export { planTargetMarkers, type PlanTargetMarkers } from "./targetMarkers";
