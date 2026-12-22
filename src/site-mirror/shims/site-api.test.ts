import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TOKEN_STORAGE_KEY } from "@/lib/auth-constants";
import { siteFetch } from "./site-api";

describe("siteFetch", () => {
  const fetchMock = vi.fn(
    async (..._args: Parameters<typeof fetch>) => new Response("{}"),
  );
  const sentHeaders = () => new Headers(fetchMock.mock.calls[0]?.[1]?.headers);

  beforeEach(() => {
    fetchMock.mockClear();
    vi.stubGlobal("fetch", fetchMock);
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => (key === TOKEN_STORAGE_KEY ? "jwt" : null),
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("adds the staff token to string URLs", async () => {
    await siteFetch("/unearth-api/nation/sector-emissions");
    expect(sentHeaders().get("Authorization")).toBe("Bearer jwt");
  });

  it("keeps the headers of a Request", async () => {
    await siteFetch(
      new Request("https://example.test/x", {
        headers: { Accept: "text/csv" },
      }),
    );
    expect(sentHeaders().get("Accept")).toBe("text/csv");
    expect(sentHeaders().get("Authorization")).toBe("Bearer jwt");
  });

  it("sends no Authorization header when signed out", async () => {
    vi.stubGlobal("localStorage", { getItem: () => null });
    await siteFetch("/unearth-api/pages/companies");
    expect(sentHeaders().has("Authorization")).toBe(false);
  });
});
