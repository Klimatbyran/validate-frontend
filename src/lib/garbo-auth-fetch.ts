/**
 * Authenticated fetch for Garbo API. Adds Bearer token from storage.
 * Use for any Garbo endpoint that requires auth
 * (e.g. tag-options, future company-tags PATCH).
 */

import { TOKEN_STORAGE_KEY } from "@/lib/auth-constants";

/** Bearer headers from stored staff JWT (empty object when logged out). */
export function getGarboAuthHeaders(): Record<string, string> {
  const token =
    typeof localStorage !== "undefined"
      ? localStorage.getItem(TOKEN_STORAGE_KEY)
      : null;
  if (!token) return {};
  return { Authorization: `Bearer ${token}` };
}

const AUTH_REQUIRED_COALESCE_MS = 250;
let lastAuthRequiredDispatchAt = 0;

/** @internal Resets module state between Vitest cases. */
export function resetGarboAuthFetchStateForTests(): void {
  lastAuthRequiredDispatchAt = 0;
}

/** Match axios api interceptor: clear stale JWT and signal re-login. */
function handleUnauthorizedResponse(): void {
  if (typeof window === "undefined") return;
  if (typeof localStorage !== "undefined") {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
  const now = Date.now();
  if (now - lastAuthRequiredDispatchAt < AUTH_REQUIRED_COALESCE_MS) return;
  lastAuthRequiredDispatchAt = now;
  window.dispatchEvent(new CustomEvent("auth-required"));
}

/** Thrown by API functions when the server signals the user is not authenticated. */
export class ApiAuthError extends Error {
  constructor() {
    super("AUTH_REQUIRED");
  }
}

/**
 * Call inside a non-ok branch to throw ApiAuthError for staff JWT auth failures.
 * Unearth staff routes return 401/403 for auth problems; 500 means a server error.
 */
export function throwIfAuthError(status: number): void {
  if (status === 401 || status === 403) {
    throw new ApiAuthError();
  }
}

/**
 * Fetch with Garbo auth: Bearer token from storage.
 * Uses credentials: "omit" so cross-origin requests (e.g. validate-stage → stage-api)
 * don't require Access-Control-Allow-Credentials: true from the server. Auth is via
 * the Authorization header only; cookies are not used for these API calls.
 * On 401, clears the token and dispatches auth-required (same as axios GETs).
 */
export async function garboAuthFetch(
  url: string,
  options: RequestInit = {},
): Promise<Response> {
  const headers = new Headers(options.headers);
  Object.entries(getGarboAuthHeaders()).forEach(([k, v]) => headers.set(k, v));
  const res = await fetch(url, { ...options, headers, credentials: "omit" });
  if (res.status === 401) {
    handleUnauthorizedResponse();
  }
  return res;
}
