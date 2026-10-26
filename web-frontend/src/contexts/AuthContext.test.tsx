import {
  act,
  render,
  renderHook,
  screen,
  waitFor,
} from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { authApi, tokenStorage } from "@/services/api";
import { sampleUser } from "@/test/utils";

vi.mock("@/services/api", () => ({
  authApi: { me: vi.fn(), login: vi.fn(), register: vi.fn(), logout: vi.fn() },
  tokenStorage: { getAccess: vi.fn(), clear: vi.fn() },
  apiErrorMessage: vi.fn((e: Error) => e.message),
}));

const wrapper = ({ children }: { children: ReactNode }) => (
  <AuthProvider>{children}</AuthProvider>
);

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(tokenStorage.getAccess).mockReturnValue(null);
});

describe("useAuth", () => {
  it("throws outside of a provider", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => renderHook(() => useAuth())).toThrow(
      "useAuth must be used within an AuthProvider",
    );
    spy.mockRestore();
  });
});

describe("AuthProvider bootstrap", () => {
  it("finishes loading unauthenticated when there is no token", async () => {
    const { result } = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.user).toBeNull();
    expect(result.current.isAuthenticated).toBe(false);
    expect(authApi.me).not.toHaveBeenCalled();
  });

  it("stays in the loading state while the stored session is being verified", () => {
    vi.mocked(tokenStorage.getAccess).mockReturnValue("tok");
    vi.mocked(authApi.me).mockReturnValue(new Promise(() => {}));
    const { result } = renderHook(() => useAuth(), { wrapper });
    expect(result.current.isLoading).toBe(true);
  });

  it("restores the session from a stored token", async () => {
    vi.mocked(tokenStorage.getAccess).mockReturnValue("tok");
    vi.mocked(authApi.me).mockResolvedValue(sampleUser);
    const { result } = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.user).toEqual(sampleUser);
    expect(result.current.isAuthenticated).toBe(true);
  });

  it("clears an invalid token", async () => {
    vi.mocked(tokenStorage.getAccess).mockReturnValue("bad");
    vi.mocked(authApi.me).mockRejectedValue(new Error("401"));
    const { result } = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(tokenStorage.clear).toHaveBeenCalled();
    expect(result.current.user).toBeNull();
  });
});

describe("AuthProvider actions", () => {
  const ready = async () => {
    const hook = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(hook.result.current.isLoading).toBe(false));
    return hook;
  };

  it("login stores and returns the user", async () => {
    vi.mocked(authApi.login).mockResolvedValue({
      user: sampleUser,
      message: "",
      access_token: "a",
      refresh_token: "r",
    });
    const { result } = await ready();
    let returned;
    await act(async () => {
      returned = await result.current.login("a@b.co", "pw");
    });
    expect(authApi.login).toHaveBeenCalledWith("a@b.co", "pw");
    expect(returned).toEqual(sampleUser);
    expect(result.current.user).toEqual(sampleUser);
    expect(result.current.isAuthenticated).toBe(true);
  });

  it("login failures propagate and leave the user signed out", async () => {
    vi.mocked(authApi.login).mockRejectedValue(new Error("bad creds"));
    const { result } = await ready();
    await act(async () => {
      await expect(result.current.login("a", "b")).rejects.toThrow("bad creds");
    });
    expect(result.current.user).toBeNull();
  });

  it("register stores the new user", async () => {
    vi.mocked(authApi.register).mockResolvedValue({
      user: sampleUser,
      message: "",
      access_token: "a",
      refresh_token: "r",
    });
    const { result } = await ready();
    const payload = {
      email: "a@b.co",
      password: "Pw1!aaaa",
      first_name: "A",
      last_name: "B",
    };
    await act(async () => {
      await result.current.register(payload);
    });
    expect(authApi.register).toHaveBeenCalledWith(payload);
    expect(result.current.user).toEqual(sampleUser);
  });

  it("logout clears the user", async () => {
    vi.mocked(tokenStorage.getAccess).mockReturnValue("tok");
    vi.mocked(authApi.me).mockResolvedValue(sampleUser);
    vi.mocked(authApi.logout).mockResolvedValue();
    const { result } = await ready();
    await act(async () => {
      await result.current.logout();
    });
    expect(result.current.user).toBeNull();
  });

  it("logout clears the user even if the API call fails", async () => {
    vi.mocked(tokenStorage.getAccess).mockReturnValue("tok");
    vi.mocked(authApi.me).mockResolvedValue(sampleUser);
    vi.mocked(authApi.logout).mockRejectedValue(new Error("offline"));
    const { result } = await ready();
    await act(async () => {
      await expect(result.current.logout()).rejects.toThrow("offline");
    });
    expect(result.current.user).toBeNull();
  });

  it("refreshUser replaces the user", async () => {
    vi.mocked(tokenStorage.getAccess).mockReturnValue("tok");
    vi.mocked(authApi.me).mockResolvedValueOnce(sampleUser);
    const { result } = await ready();
    vi.mocked(authApi.me).mockResolvedValueOnce({
      ...sampleUser,
      first_name: "Grace",
    });
    await act(async () => {
      await result.current.refreshUser();
    });
    expect(result.current.user?.first_name).toBe("Grace");
  });

  it("refreshUser keeps the current user when the call fails", async () => {
    vi.mocked(tokenStorage.getAccess).mockReturnValue("tok");
    vi.mocked(authApi.me).mockResolvedValueOnce(sampleUser);
    const { result } = await ready();
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(authApi.me).mockRejectedValueOnce(new Error("offline"));
    await act(async () => {
      await result.current.refreshUser();
    });
    expect(result.current.user).toEqual(sampleUser);
    expect(spy).toHaveBeenCalledWith("offline");
    spy.mockRestore();
  });

  it("renders children", () => {
    render(
      <AuthProvider>
        <span>child</span>
      </AuthProvider>,
    );
    expect(screen.getByText("child")).toBeInTheDocument();
  });
});
