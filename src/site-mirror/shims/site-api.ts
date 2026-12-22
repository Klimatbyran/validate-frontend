/**
 * Where the mirrored site code sends its API calls. The site calls "/api/..."
 * (proxied to api.unearthdata.ai); in Validate "/api" is the pipeline backend,
 * so the sync script rewrites those literals to call siteApiBase() instead:
 * Validate's Unearth proxy (stage in local dev unless VITE_UNEARTH_TARGET says
 * otherwise; /unearth-api in deployed Validate). Same API the site reads.
 */
import { getUnearthApiBaseUrl } from "@/config/api-env";
import { getGarboAuthHeaders } from "@/lib/garbo-auth-fetch";

export function siteApiBase(): string {
  return getUnearthApiBaseUrl();
}

/**
 * fetch() for the mirrored site code, with the staff JWT added. The site's API is
 * public, but Validate's nginx only proxies /unearth-api for signed-in staff.
 */
export function siteFetch(
  input: RequestInfo | URL,
  init: RequestInit = {},
): Promise<Response> {
  const headers = new Headers(
    init.headers ?? (input instanceof Request ? input.headers : undefined),
  );
  Object.entries(getGarboAuthHeaders()).forEach(([key, value]) =>
    headers.set(key, value),
  );
  return fetch(input, { ...init, headers });
}
