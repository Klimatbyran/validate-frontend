/**
 * Auth API client (Unearth base + /auth). Follows VITE_UNEARTH_TARGET or VITE_API_MODE.
 */

import axios from "axios";
import { getUnearthApiBaseUrl } from "@/config/api-env";

export function getAuthApiBaseUrl(): string {
  return `${getUnearthApiBaseUrl()}/auth`.replace(/\/+/g, "/");
}

export const authApi = axios.create({
  headers: {
    Accept: "application/json",
    "Content-Type": "application/json",
  },
  timeout: 30000,
});

authApi.interceptors.request.use((config) => {
  config.baseURL = getAuthApiBaseUrl();
  return config;
});

/**
 * Authenticate with GitHub OAuth code
 * @param code OAuth code from GitHub callback
 * @param state Optional state parameter from GitHub callback
 * @returns JWT token and optional redirect_uri
 */
export async function authenticateWithGithub(
  code: string,
  state?: string | null,
): Promise<{ token: string; redirect_uri?: string }> {
  const payload: { code: string; state?: string } = { code };
  if (state) {
    payload.state = state;
  }
  const response = await authApi.post("/github", payload);
  return response.data;
}

/**
 * Cancel the token on the server. Best effort: the browser is already signed
 * out, and the token still expires by itself if this fails.
 */
export async function cancelToken(token: string): Promise<void> {
  try {
    await authApi.post("/logout", null, {
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch (error) {
    console.warn("Could not cancel the session on the server:", error);
  }
}

/** OAuth redirect: always current origin so user returns to this app. */
function getCallbackUrl(): string {
  return `${window.location.origin}/auth/callback`;
}

/**
 * Get GitHub OAuth initiation URL.
 * In dev uses relative path (Vite proxy); in production uses absolute URL.
 */
export function getGithubAuthUrl(): string {
  const callbackUrl = getCallbackUrl();
  const redirectUri = encodeURIComponent(callbackUrl);
  return `${getAuthApiBaseUrl()}/github?redirect_uri=${redirectUri}`;
}
