/**
 * Where the mirrored site code sends its API calls. The site calls "/api/..."
 * (proxied to api.unearthdata.ai); in Validate "/api" is the pipeline backend,
 * so the sync script rewrites those literals to call siteApiBase() instead:
 * Validate's Unearth proxy (stage in local dev unless VITE_UNEARTH_TARGET says
 * otherwise; /unearth-api in deployed Validate). Same API the site reads.
 */
import { getUnearthApiBaseUrl } from "@/config/api-env";

export function siteApiBase(): string {
  return getUnearthApiBaseUrl();
}
