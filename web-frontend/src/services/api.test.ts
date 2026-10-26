import axios, { AxiosError, type InternalAxiosRequestConfig } from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  adminApi,
  apiClient,
  apiErrorCode,
  apiErrorMessage,
  authApi,
  complianceApi,
  creditsApi,
  forecastApi,
  marketApi,
  projectsApi,
  tokenStorage,
  tradingApi,
  userApi,
} from "@/services/api";

type Handler = (config: InternalAxiosRequestConfig) => unknown;

/** Replace the network layer so the real interceptors run against fakes. */
function useAdapter(handler: Handler) {
  const adapter = vi.fn(async (config: InternalAxiosRequestConfig) => {
    const result = handler(config);
    if (result instanceof Error) throw result;
    return {
      data: result,
      status: 200,
      statusText: "OK",
      headers: {},
      config,
    };
  });
  apiClient.defaults.adapter = adapter as never;
  return adapter;
}

function httpError(
  config: InternalAxiosRequestConfig,
  status: number,
  data: unknown = {},
) {
  return new AxiosError(
    `Request failed with status code ${status}`,
    "ERR_BAD_REQUEST",
    config,
    {},
    { status, statusText: "", headers: {}, config, data },
  );
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("tokenStorage", () => {
  it("stores and reads tokens", () => {
    tokenStorage.set("a", "r");
    expect(tokenStorage.getAccess()).toBe("a");
    expect(tokenStorage.getRefresh()).toBe("r");
  });

  it("keeps the refresh token when only an access token is set", () => {
    tokenStorage.set("a", "r");
    tokenStorage.set("a2");
    expect(tokenStorage.getAccess()).toBe("a2");
    expect(tokenStorage.getRefresh()).toBe("r");
  });

  it("clears both tokens", () => {
    tokenStorage.set("a", "r");
    tokenStorage.clear();
    expect(tokenStorage.getAccess()).toBeNull();
    expect(tokenStorage.getRefresh()).toBeNull();
  });
});

describe("apiClient configuration", () => {
  it("targets the local backend by default with JSON headers", () => {
    expect(apiClient.defaults.baseURL).toBe("http://localhost:5000/api");
    expect(apiClient.defaults.timeout).toBe(15000);
    expect(apiClient.defaults.headers["Content-Type"]).toBe("application/json");
  });
});

describe("request interceptor", () => {
  it("adds a bearer token when one is stored", async () => {
    tokenStorage.set("tok");
    const adapter = useAdapter(() => ({}));
    await apiClient.get("/anything");
    expect(adapter.mock.calls[0][0].headers.Authorization).toBe("Bearer tok");
  });

  it("sends anonymous requests without a token", async () => {
    const adapter = useAdapter(() => ({}));
    await apiClient.get("/anything");
    expect(adapter.mock.calls[0][0].headers.Authorization).toBeUndefined();
  });
});

describe("response interceptor", () => {
  it("passes non-401 errors straight through", async () => {
    tokenStorage.set("a", "r");
    const post = vi.spyOn(axios, "post");
    useAdapter((c) => httpError(c, 500, { message: "boom" }));
    await expect(apiClient.get("/x")).rejects.toMatchObject({
      response: { status: 500 },
    });
    expect(post).not.toHaveBeenCalled();
  });

  it.each(["/auth/login", "/auth/register", "/auth/refresh"])(
    "never refreshes on %s",
    async (url) => {
      tokenStorage.set("a", "r");
      const post = vi.spyOn(axios, "post");
      useAdapter((c) => httpError(c, 401));
      await expect(apiClient.post(url)).rejects.toBeDefined();
      expect(post).not.toHaveBeenCalled();
    },
  );

  it("clears tokens when a 401 arrives and there is no refresh token", async () => {
    tokenStorage.set("stale");
    useAdapter((c) => httpError(c, 401));
    await expect(apiClient.get("/x")).rejects.toBeDefined();
    expect(tokenStorage.getAccess()).toBeNull();
  });

  it("refreshes the token and replays the original request", async () => {
    tokenStorage.set("old", "refresh-1");
    const post = vi
      .spyOn(axios, "post")
      .mockResolvedValue({ data: { access_token: "new" } });
    let calls = 0;
    const adapter = useAdapter((c) => {
      calls += 1;
      return calls === 1 ? httpError(c, 401) : { replayed: true };
    });

    const res = await apiClient.get("/trading/orders");

    expect(res.data).toEqual({ replayed: true });
    expect(post).toHaveBeenCalledWith(
      "http://localhost:5000/api/auth/refresh",
      null,
      { headers: { Authorization: "Bearer refresh-1" } },
    );
    expect(tokenStorage.getAccess()).toBe("new");
    expect(tokenStorage.getRefresh()).toBe("refresh-1");
    expect(adapter).toHaveBeenCalledTimes(2);
    expect(adapter.mock.calls[1][0].headers.Authorization).toBe("Bearer new");
  });

  it("does not loop if the replayed request is also rejected", async () => {
    tokenStorage.set("old", "r");
    const post = vi
      .spyOn(axios, "post")
      .mockResolvedValue({ data: { access_token: "new" } });
    useAdapter((c) => httpError(c, 401));
    await expect(apiClient.get("/x")).rejects.toBeDefined();
    expect(post).toHaveBeenCalledTimes(1);
  });

  it("clears tokens and sends the user to /login when refresh fails", async () => {
    tokenStorage.set("old", "r");
    vi.spyOn(axios, "post").mockRejectedValue(new Error("refresh denied"));
    const original = window.location;
    Object.defineProperty(window, "location", {
      configurable: true,
      value: { href: "/dashboard" },
    });
    try {
      useAdapter((c) => httpError(c, 401));
      await expect(apiClient.get("/x")).rejects.toThrow("refresh denied");
      expect(tokenStorage.getAccess()).toBeNull();
      expect(tokenStorage.getRefresh()).toBeNull();
      expect(window.location.href).toBe("/login");
    } finally {
      Object.defineProperty(window, "location", {
        configurable: true,
        value: original,
      });
    }
  });
});

describe("apiErrorCode / apiErrorMessage", () => {
  const axiosErr = (data: unknown, message = "Request failed") =>
    new AxiosError(
      message,
      "ERR",
      undefined,
      {},
      {
        status: 400,
        statusText: "",
        headers: {},
        config: {} as InternalAxiosRequestConfig,
        data,
      },
    );

  it("reads the backend error code", () => {
    expect(apiErrorCode(axiosErr({ code: "model_unavailable" }))).toBe(
      "model_unavailable",
    );
    expect(apiErrorCode(new Error("x"))).toBeUndefined();
    expect(apiErrorCode(null)).toBeUndefined();
  });

  it("prefers message, then error, then the axios message", () => {
    expect(apiErrorMessage(axiosErr({ message: "m", error: "e" }))).toBe("m");
    expect(apiErrorMessage(axiosErr({ error: "e" }))).toBe("e");
    expect(apiErrorMessage(axiosErr({}, "axios says"))).toBe("axios says");
  });

  it("uses plain Error messages and the fallback", () => {
    expect(apiErrorMessage(new Error("plain"))).toBe("plain");
    expect(apiErrorMessage("weird", "fallback")).toBe("fallback");
    expect(apiErrorMessage(undefined)).toBe(
      "Something went wrong. Please try again.",
    );
  });
});

describe("endpoint wrappers", () => {
  let adapter: ReturnType<typeof useAdapter>;
  const last = () => adapter.mock.calls[adapter.mock.calls.length - 1][0];

  beforeEach(() => {
    adapter = useAdapter(() => ({
      ok: true,
      user: { id: 1 },
      ticker: { v: 1 },
    }));
  });

  it("authApi.login stores tokens", async () => {
    adapter = useAdapter(() => ({
      user: { id: 1 },
      access_token: "A",
      refresh_token: "R",
    }));
    const data = await authApi.login("a@b.co", "pw");
    expect(last().method).toBe("post");
    expect(last().url).toBe("/auth/login");
    expect(JSON.parse(last().data)).toEqual({
      email: "a@b.co",
      password: "pw",
    });
    expect(data.user).toEqual({ id: 1 });
    expect(tokenStorage.getAccess()).toBe("A");
    expect(tokenStorage.getRefresh()).toBe("R");
  });

  it("authApi.register stores tokens", async () => {
    adapter = useAdapter(() => ({
      user: {},
      access_token: "A",
      refresh_token: "R",
    }));
    await authApi.register({
      email: "a@b.co",
      password: "Pw1!aaaa",
      first_name: "A",
      last_name: "B",
    });
    expect(last().url).toBe("/auth/register");
    expect(tokenStorage.getAccess()).toBe("A");
  });

  it("authApi.logout clears tokens even if the request fails", async () => {
    tokenStorage.set("a", "r");
    adapter = useAdapter((c) => httpError(c, 500));
    await expect(authApi.logout()).rejects.toBeDefined();
    expect(tokenStorage.getAccess()).toBeNull();
  });

  it("authApi.me unwraps the user", async () => {
    await expect(authApi.me()).resolves.toEqual({ id: 1 });
    expect(last().url).toBe("/auth/me");
  });

  it("authApi.changePassword and verifyEmail", async () => {
    await authApi.changePassword("old", "new");
    expect(last().url).toBe("/auth/change-password");
    expect(JSON.parse(last().data)).toEqual({
      current_password: "old",
      new_password: "new",
    });
    await authApi.verifyEmail();
    expect(last().url).toBe("/auth/verify-email");
  });

  it("userApi.updateMyProfile PUTs", async () => {
    await expect(userApi.updateMyProfile({ city: "x" })).resolves.toEqual({
      id: 1,
    });
    expect(last().method).toBe("put");
    expect(last().url).toBe("/users/me/profile");
  });

  it("creditsApi", async () => {
    await creditsApi.list({ page: 2 });
    expect(last().url).toBe("/carbon-credits/");
    expect(last().params).toEqual({ page: 2 });
    await creditsApi.get(5);
    expect(last().url).toBe("/carbon-credits/5");
    await creditsApi.retire(5);
    expect(last().method).toBe("post");
    expect(last().url).toBe("/carbon-credits/5/retire");
    await creditsApi.verifyTx(5);
    expect(last().url).toBe("/carbon-credits/5/verify-tx");
    await creditsApi.blockchainStatus();
    expect(last().url).toBe("/carbon-credits/blockchain/status");
  });

  it("projectsApi", async () => {
    await projectsApi.list({ type: "blue_carbon" });
    expect(last().url).toBe("/carbon-credits/projects");
    expect(last().params).toEqual({ type: "blue_carbon" });
    await projectsApi.get(3);
    expect(last().url).toBe("/carbon-credits/projects/3");
    await projectsApi.credits(3);
    expect(last().url).toBe("/carbon-credits/projects/3/credits");
    adapter = useAdapter(() => ({ project: { id: 9 } }));
    await expect(projectsApi.create({ name: "x" })).resolves.toEqual({ id: 9 });
    expect(last().method).toBe("post");
  });

  it("tradingApi", async () => {
    await tradingApi.createOrder({
      order_type: "market",
      side: "buy",
      quantity: 1,
      credit_type: "x",
    });
    expect(last().url).toBe("/trading/orders");
    expect(last().method).toBe("post");
    await tradingApi.listOrders({ status: "open" });
    expect(last().params).toEqual({ status: "open" });
    await tradingApi.getOrder("ORD-1");
    expect(last().url).toBe("/trading/orders/ORD-1");
    await tradingApi.cancelOrder("ORD-1");
    expect(last().url).toBe("/trading/orders/ORD-1/cancel");
    await tradingApi.listTrades();
    expect(last().url).toBe("/trading/trades");
    await tradingApi.portfolios();
    expect(last().url).toBe("/trading/portfolio");
    await tradingApi.holdings();
    expect(last().url).toBe("/trading/portfolio/holdings");
  });

  it("marketApi", async () => {
    await expect(marketApi.ticker("reforestation")).resolves.toEqual({ v: 1 });
    expect(last().url).toBe("/market/ticker/reforestation");
    await marketApi.depth("x");
    expect(last().params).toEqual({ levels: 10 });
    await marketApi.depth("x", 4);
    expect(last().params).toEqual({ levels: 4 });
    await marketApi.ohlcv("x", { days: 7 });
    expect(last().url).toBe("/market/prices/x/ohlcv");
    await marketApi.statistics({ days: 7 });
    expect(last().url).toBe("/market/statistics");
    await marketApi.recentTrades({ limit: 8 });
    expect(last().url).toBe("/market/trades/recent");
    await marketApi.data();
    await marketApi.prices();
    await marketApi.summary();
    await marketApi.health();
    expect(last().url).toBe("/market/health");
  });

  it("forecastApi encodes the symbol", async () => {
    await forecastApi.status();
    expect(last().url).toBe("/forecast/status");
    await forecastApi.price("VCS REDD/2024", { horizon: 7 });
    expect(last().url).toBe("/forecast/price/VCS%20REDD%2F2024");
    await forecastApi.demand({ price: 1, volume: 2, season: "summer" });
    expect(last().url).toBe("/forecast/demand");
    await forecastApi.train({ model: "price" });
    expect(last().url).toBe("/forecast/train");
  });

  it("complianceApi", async () => {
    await complianceApi.myStatus();
    expect(last().url).toBe("/compliance/status");
    await complianceApi.userStatus(4);
    expect(last().url).toBe("/compliance/status/4");
    await complianceApi.records({ per_page: 10 });
    await complianceApi.updateRecord(2, { status: "closed" });
    expect(last().method).toBe("put");
    expect(last().url).toBe("/compliance/records/2");
    await complianceApi.reports();
    await complianceApi.submitReport(3);
    expect(last().url).toBe("/compliance/reports/3/submit");
    await complianceApi.approveReport(3);
    expect(last().url).toBe("/compliance/reports/3/approve");
    await complianceApi.amlSummary();
    expect(last().url).toBe("/compliance/aml/summary");
    adapter = useAdapter(() => ({ report: { id: 7 } }));
    await expect(complianceApi.createReport({})).resolves.toEqual({ id: 7 });
  });

  it("adminApi", async () => {
    await adminApi.users({ role: "admin" });
    expect(last().url).toBe("/admin/users");
    await adminApi.updateUserStatus(9, "suspended", "fraud");
    expect(last().method).toBe("put");
    expect(last().url).toBe("/admin/users/9/status");
    expect(JSON.parse(last().data)).toEqual({
      status: "suspended",
      reason: "fraud",
    });
  });
});
