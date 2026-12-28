import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useAuth } from "@/hooks/useAuth";
import { authApi } from "@/lib/auth-api";
import { TOKEN_STORAGE_KEY } from "@/lib/auth-constants";
import { AuthProvider } from "./AuthContext";

function LogoutButton() {
  const { isAuthenticated, logout } = useAuth();
  return (
    <button type="button" onClick={logout}>
      {isAuthenticated ? "Log out" : "Log out (signed out)"}
    </button>
  );
}

function renderProvider() {
  render(
    <MemoryRouter>
      <AuthProvider>
        <LogoutButton />
      </AuthProvider>
    </MemoryRouter>,
  );
}

const clickLogout = () => userEvent.setup().click(screen.getByRole("button"));

function makeToken() {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  return `x.${btoa(JSON.stringify({ exp, name: "Test", id: "1" }))}.x`;
}

describe("AuthProvider logout", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("cancels the token on the server", async () => {
    const post = vi.spyOn(authApi, "post").mockResolvedValue({});
    const token = makeToken();
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
    renderProvider();

    await clickLogout();

    expect(post).toHaveBeenCalledWith("/logout", null, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(localStorage.getItem(TOKEN_STORAGE_KEY)).toBeNull();
  });

  it("signs out in the browser even if the server call fails", async () => {
    vi.spyOn(authApi, "post").mockRejectedValue(new Error("offline"));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    localStorage.setItem(TOKEN_STORAGE_KEY, makeToken());
    renderProvider();

    await clickLogout();

    expect(localStorage.getItem(TOKEN_STORAGE_KEY)).toBeNull();
    await vi.waitFor(() => expect(warn).toHaveBeenCalledOnce());
  });

  it("does not call the server when it already rejected the token", () => {
    const post = vi.spyOn(authApi, "post").mockResolvedValue({});
    localStorage.setItem(TOKEN_STORAGE_KEY, makeToken());
    renderProvider();

    act(() => {
      window.dispatchEvent(new CustomEvent("auth-required"));
    });

    expect(localStorage.getItem(TOKEN_STORAGE_KEY)).toBeNull();
    expect(post).not.toHaveBeenCalled();
  });

  it("signs out when another tab does", () => {
    localStorage.setItem(TOKEN_STORAGE_KEY, makeToken());
    renderProvider();
    expect(screen.getByText("Log out")).toBeInTheDocument();

    act(() => {
      window.dispatchEvent(
        new StorageEvent("storage", { key: TOKEN_STORAGE_KEY, newValue: null }),
      );
    });

    expect(screen.getByText("Log out (signed out)")).toBeInTheDocument();
  });
});
