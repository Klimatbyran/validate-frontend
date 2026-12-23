import { act, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useAuth } from "@/hooks/useAuth";
import { TOKEN_STORAGE_KEY } from "@/lib/auth-constants";
import { AuthProvider } from "./AuthContext";

function tokenExpiringIn(seconds: number): string {
  const payload = {
    id: "u1",
    name: "alice",
    exp: Math.floor(Date.now() / 1000) + seconds,
  };
  return `header.${btoa(JSON.stringify(payload))}.signature`;
}

function Status() {
  return <p>{useAuth().isAuthenticated ? "signed in" : "signed out"}</p>;
}

function renderStatus() {
  render(
    <MemoryRouter>
      <AuthProvider>
        <Status />
      </AuthProvider>
    </MemoryRouter>,
  );
}

describe("AuthProvider token expiry", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    localStorage.setItem(TOKEN_STORAGE_KEY, tokenExpiringIn(60));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("logs out when the token expires", () => {
    renderStatus();
    expect(screen.getByText("signed in")).toBeTruthy();

    act(() => vi.advanceTimersByTime(61_000));

    expect(screen.getByText("signed out")).toBeTruthy();
    expect(localStorage.getItem(TOKEN_STORAGE_KEY)).toBeNull();
  });

  it("keeps the session when another tab has renewed the token", () => {
    renderStatus();
    const renewed = tokenExpiringIn(3600);
    localStorage.setItem(TOKEN_STORAGE_KEY, renewed);

    act(() => vi.advanceTimersByTime(61_000));

    expect(screen.getByText("signed in")).toBeTruthy();
    expect(localStorage.getItem(TOKEN_STORAGE_KEY)).toBe(renewed);
  });
});
