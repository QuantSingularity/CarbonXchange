import axios from "axios";
import * as SecureStore from "expo-secure-store";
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
  setSessionExpiredHandler,
  tokenStorage,
  tradingApi,
  userApi,
} from "../../services/api";

const http = axios._instance;
const requestHandler = axios._handlers.request[0];
const responseHandler = axios._handlers.response[0];

const axiosError = (status, data, config = { url: "/trading/orders" }) => {
  const err = new Error(`Request failed with status code ${status}`);
  err.isAxiosError = true;
  err.config = { ...config };
  err.response = { status, data };
  return err;
};

beforeEach(() => {
  SecureStore.__store.clear();
  http.get.mockReset();
  http.post.mockReset();
  http.put.mockReset();
  http.mockReset();
  axios.post.mockReset();
  setSessionExpiredHandler(null);
});

describe("axios client setup", () => {
  it("creates one client with the configured base URL and timeout", () => {
    expect(axios.create).toHaveBeenCalledTimes(1);
    expect(axios.create).toHaveBeenCalledWith({
      baseURL: "http://localhost:5000/api",
      timeout: 30000,
      headers: { "Content-Type": "application/json" },
    });
    expect(apiClient).toBe(http);
  });

  it("registers a request and a response interceptor", () => {
    expect(requestHandler).toBeDefined();
    expect(responseHandler).toBeDefined();
  });
});

describe("tokenStorage", () => {
  it("round-trips access and refresh tokens", async () => {
    await tokenStorage.set("access-1", "refresh-1");
    expect(await tokenStorage.getAccess()).toBe("access-1");
    expect(await tokenStorage.getRefresh()).toBe("refresh-1");
  });

  it("only writes the tokens that are provided", async () => {
    await tokenStorage.set("access-1", "refresh-1");
    await tokenStorage.set("access-2");
    expect(await tokenStorage.getAccess()).toBe("access-2");
    expect(await tokenStorage.getRefresh()).toBe("refresh-1");
  });

  it("clears both tokens", async () => {
    await tokenStorage.set("a", "r");
    await tokenStorage.clear();
    expect(await tokenStorage.getAccess()).toBeNull();
    expect(await tokenStorage.getRefresh()).toBeNull();
  });
});

describe("request interceptor", () => {
  it("attaches the bearer token when one is stored", async () => {
    await tokenStorage.set("tok");
    const config = await requestHandler.onFulfilled({
      method: "get",
      url: "/x",
      headers: {},
    });
    expect(config.headers.Authorization).toBe("Bearer tok");
  });

  it("leaves requests anonymous when there is no token", async () => {
    const config = await requestHandler.onFulfilled({
      method: "get",
      url: "/x",
      headers: {},
    });
    expect(config.headers.Authorization).toBeUndefined();
  });
});

describe("response interceptor", () => {
  it("passes successful responses through untouched", () => {
    const res = { data: { ok: true } };
    expect(responseHandler.onFulfilled(res)).toBe(res);
  });

  it("rejects non-401 errors unchanged", async () => {
    const err = axiosError(500, { message: "boom" });
    await expect(responseHandler.onRejected(err)).rejects.toBe(err);
    expect(axios.post).not.toHaveBeenCalled();
  });

  it("does not try to refresh on auth routes", async () => {
    await tokenStorage.set("a", "r");
    for (const url of ["/auth/login", "/auth/register", "/auth/refresh"]) {
      const err = axiosError(401, {}, { url });
      await expect(responseHandler.onRejected(err)).rejects.toBe(err);
    }
    expect(axios.post).not.toHaveBeenCalled();
  });

  it("signs the user out when a 401 arrives and no refresh token exists", async () => {
    const onExpired = jest.fn();
    setSessionExpiredHandler(onExpired);
    await tokenStorage.set("stale-access");
    const err = axiosError(401, {});

    await expect(responseHandler.onRejected(err)).rejects.toBe(err);

    expect(onExpired).toHaveBeenCalledTimes(1);
    expect(await tokenStorage.getAccess()).toBeNull();
  });

  it("tolerates a missing session-expired handler", async () => {
    const err = axiosError(401, {});
    await expect(responseHandler.onRejected(err)).rejects.toBe(err);
  });

  it("refreshes the access token and retries the original request", async () => {
    await tokenStorage.set("old-access", "refresh-1");
    axios.post.mockResolvedValueOnce({ data: { access_token: "new-access" } });
    http.mockResolvedValueOnce({ data: { retried: true } });
    const err = axiosError(401, {});

    const result = await responseHandler.onRejected(err);

    expect(axios.post).toHaveBeenCalledWith(
      "http://localhost:5000/api/auth/refresh",
      null,
      { headers: { Authorization: "Bearer refresh-1" } },
    );
    expect(await tokenStorage.getAccess()).toBe("new-access");
    expect(await tokenStorage.getRefresh()).toBe("refresh-1");
    expect(err.config._retry).toBe(true);
    expect(http).toHaveBeenCalledWith(err.config);
    expect(result).toEqual({ data: { retried: true } });
  });

  it("does not retry a request more than once", async () => {
    await tokenStorage.set("a", "r");
    const err = axiosError(401, {}, { url: "/x", _retry: true });
    await expect(responseHandler.onRejected(err)).rejects.toBe(err);
    expect(axios.post).not.toHaveBeenCalled();
  });

  it("clears the session and notifies the app when refresh fails", async () => {
    const onExpired = jest.fn();
    setSessionExpiredHandler(onExpired);
    await tokenStorage.set("a", "r");
    const refreshFailure = new Error("refresh denied");
    axios.post.mockRejectedValueOnce(refreshFailure);

    await expect(responseHandler.onRejected(axiosError(401, {}))).rejects.toBe(
      refreshFailure,
    );

    expect(onExpired).toHaveBeenCalledTimes(1);
    expect(await tokenStorage.getAccess()).toBeNull();
    expect(await tokenStorage.getRefresh()).toBeNull();
  });

  it("queues concurrent 401s behind a single refresh call", async () => {
    await tokenStorage.set("a", "r");
    let resolveRefresh;
    axios.post.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveRefresh = resolve;
      }),
    );
    http.mockResolvedValue({ data: { ok: true } });

    const first = responseHandler.onRejected(
      axiosError(401, {}, { url: "/a" }),
    );
    // Give the first call time to reach the (pending) refresh request.
    await new Promise((r) => setImmediate(r));
    const second = responseHandler.onRejected(
      axiosError(401, {}, { url: "/b" }),
    );
    await new Promise((r) => setImmediate(r));

    resolveRefresh({ data: { access_token: "fresh" } });
    await Promise.all([first, second]);

    expect(axios.post).toHaveBeenCalledTimes(1);
    expect(http).toHaveBeenCalledTimes(2);
  });
});

describe("apiErrorCode / apiErrorMessage", () => {
  it("extracts the backend error code", () => {
    expect(apiErrorCode(axiosError(503, { code: "model_unavailable" }))).toBe(
      "model_unavailable",
    );
  });

  it("returns undefined for non-axios errors", () => {
    expect(apiErrorCode(new Error("x"))).toBeUndefined();
    expect(apiErrorCode(null)).toBeUndefined();
  });

  it("prefers the server message, then error, then the axios message", () => {
    expect(apiErrorMessage(axiosError(400, { message: "m", error: "e" }))).toBe(
      "m",
    );
    expect(apiErrorMessage(axiosError(400, { error: "e" }))).toBe("e");
    expect(apiErrorMessage(axiosError(400, {}))).toBe(
      "Request failed with status code 400",
    );
  });

  it("uses the message of plain Errors", () => {
    expect(apiErrorMessage(new Error("plain"))).toBe("plain");
  });

  it("uses the fallback for unknown values", () => {
    expect(apiErrorMessage("weird", "custom fallback")).toBe("custom fallback");
    expect(apiErrorMessage(undefined)).toBe(
      "Something went wrong. Please try again.",
    );
  });
});

describe("authApi", () => {
  const user = { id: 1, email: "a@b.co" };

  it("login posts credentials and stores the returned tokens", async () => {
    http.post.mockResolvedValue({
      data: { user, access_token: "A", refresh_token: "R" },
    });
    const data = await authApi.login("a@b.co", "pw");
    expect(http.post).toHaveBeenCalledWith("/auth/login", {
      email: "a@b.co",
      password: "pw",
    });
    expect(data.user).toEqual(user);
    expect(await tokenStorage.getAccess()).toBe("A");
    expect(await tokenStorage.getRefresh()).toBe("R");
  });

  it("login surfaces errors without storing tokens", async () => {
    http.post.mockRejectedValue(axiosError(401, { message: "bad" }));
    await expect(authApi.login("a@b.co", "x")).rejects.toBeDefined();
    expect(await tokenStorage.getAccess()).toBeNull();
  });

  it("register posts the payload and stores tokens", async () => {
    http.post.mockResolvedValue({
      data: { user, access_token: "A2", refresh_token: "R2" },
    });
    const payload = { email: "a@b.co", password: "Pw1!aaaa" };
    await authApi.register(payload);
    expect(http.post).toHaveBeenCalledWith("/auth/register", payload);
    expect(await tokenStorage.getAccess()).toBe("A2");
  });

  it("logout clears tokens even when the request fails", async () => {
    await tokenStorage.set("a", "r");
    http.post.mockRejectedValue(new Error("offline"));
    await expect(authApi.logout()).rejects.toThrow("offline");
    expect(await tokenStorage.getAccess()).toBeNull();
    expect(await tokenStorage.getRefresh()).toBeNull();
  });

  it("logout clears tokens on success", async () => {
    await tokenStorage.set("a", "r");
    http.post.mockResolvedValue({ data: {} });
    await authApi.logout();
    expect(http.post).toHaveBeenCalledWith("/auth/logout");
    expect(await tokenStorage.getAccess()).toBeNull();
  });

  it("me returns the nested user", async () => {
    http.get.mockResolvedValue({ data: { user } });
    await expect(authApi.me()).resolves.toEqual(user);
    expect(http.get).toHaveBeenCalledWith("/auth/me");
  });

  it("changePassword posts snake_case fields", async () => {
    http.post.mockResolvedValue({ data: { message: "ok" } });
    await authApi.changePassword("old", "new");
    expect(http.post).toHaveBeenCalledWith("/auth/change-password", {
      current_password: "old",
      new_password: "new",
    });
  });

  it("verifyEmail posts to the verify endpoint", async () => {
    http.post.mockResolvedValue({ data: { message: "sent" } });
    await expect(authApi.verifyEmail()).resolves.toEqual({ message: "sent" });
    expect(http.post).toHaveBeenCalledWith("/auth/verify-email");
  });
});

describe("userApi", () => {
  it("updateMyProfile PUTs and returns the updated user", async () => {
    http.put.mockResolvedValue({ data: { user: { id: 2 } } });
    await expect(userApi.updateMyProfile({ city: "x" })).resolves.toEqual({
      id: 2,
    });
    expect(http.put).toHaveBeenCalledWith("/users/me/profile", { city: "x" });
  });
});

describe("resource endpoints", () => {
  beforeEach(() => {
    http.get.mockResolvedValue({ data: { ok: 1 } });
    http.post.mockResolvedValue({ data: { ok: 2 } });
    http.put.mockResolvedValue({ data: { ok: 3 } });
  });

  it("creditsApi", async () => {
    await creditsApi.list({ page: 2 });
    expect(http.get).toHaveBeenLastCalledWith("/carbon-credits/", {
      params: { page: 2 },
    });
    await creditsApi.get(5);
    expect(http.get).toHaveBeenLastCalledWith("/carbon-credits/5");
    await creditsApi.retire(5);
    expect(http.post).toHaveBeenLastCalledWith("/carbon-credits/5/retire");
    await creditsApi.blockchainStatus();
    expect(http.get).toHaveBeenLastCalledWith(
      "/carbon-credits/blockchain/status",
    );
  });

  it("projectsApi", async () => {
    await projectsApi.list();
    expect(http.get).toHaveBeenLastCalledWith("/carbon-credits/projects", {
      params: {},
    });
    await projectsApi.get(3);
    expect(http.get).toHaveBeenLastCalledWith("/carbon-credits/projects/3");
    await projectsApi.credits(3);
    expect(http.get).toHaveBeenLastCalledWith(
      "/carbon-credits/projects/3/credits",
    );
  });

  it("tradingApi", async () => {
    const order = { side: "buy", quantity: 1 };
    await tradingApi.createOrder(order);
    expect(http.post).toHaveBeenLastCalledWith("/trading/orders", order);
    await tradingApi.listOrders({ per_page: 30 });
    expect(http.get).toHaveBeenLastCalledWith("/trading/orders", {
      params: { per_page: 30 },
    });
    await tradingApi.getOrder("ORD-1");
    expect(http.get).toHaveBeenLastCalledWith("/trading/orders/ORD-1");
    await tradingApi.cancelOrder("ORD-1");
    expect(http.post).toHaveBeenLastCalledWith("/trading/orders/ORD-1/cancel");
    await tradingApi.listTrades();
    expect(http.get).toHaveBeenLastCalledWith("/trading/trades", {
      params: {},
    });
    await tradingApi.portfolios();
    expect(http.get).toHaveBeenLastCalledWith("/trading/portfolio");
    await tradingApi.holdings();
    expect(http.get).toHaveBeenLastCalledWith("/trading/portfolio/holdings");
  });

  it("marketApi", async () => {
    http.get.mockResolvedValue({ data: { ticker: { value: 9 } } });
    await expect(marketApi.ticker("reforestation")).resolves.toEqual({
      value: 9,
    });
    expect(http.get).toHaveBeenLastCalledWith("/market/ticker/reforestation");

    await marketApi.data({ symbol: "x" });
    expect(http.get).toHaveBeenLastCalledWith("/market/data", {
      params: { symbol: "x" },
    });
    await marketApi.prices();
    expect(http.get).toHaveBeenLastCalledWith("/market/prices", { params: {} });
    await marketApi.ohlcv("x", { days: 7 });
    expect(http.get).toHaveBeenLastCalledWith("/market/prices/x/ohlcv", {
      params: { days: 7 },
    });
    await marketApi.summary();
    expect(http.get).toHaveBeenLastCalledWith("/market/summary");
    await marketApi.statistics({ days: 7 });
    expect(http.get).toHaveBeenLastCalledWith("/market/statistics", {
      params: { days: 7 },
    });
    await marketApi.depth("x");
    expect(http.get).toHaveBeenLastCalledWith("/market/depth/x", {
      params: { levels: 10 },
    });
    await marketApi.depth("x", 6);
    expect(http.get).toHaveBeenLastCalledWith("/market/depth/x", {
      params: { levels: 6 },
    });
    await marketApi.recentTrades({ limit: 8 });
    expect(http.get).toHaveBeenLastCalledWith("/market/trades/recent", {
      params: { limit: 8 },
    });
  });

  it("forecastApi URL-encodes the symbol", async () => {
    await forecastApi.status();
    expect(http.get).toHaveBeenLastCalledWith("/forecast/status");
    await forecastApi.price("VCS REDD/2024", { horizon: 7 });
    expect(http.get).toHaveBeenLastCalledWith(
      "/forecast/price/VCS%20REDD%2F2024",
      { params: { horizon: 7 } },
    );
    await forecastApi.demand({ price: 1, volume: 2, season: "summer" });
    expect(http.post).toHaveBeenLastCalledWith("/forecast/demand", {
      price: 1,
      volume: 2,
      season: "summer",
    });
  });

  it("complianceApi", async () => {
    await complianceApi.myStatus();
    expect(http.get).toHaveBeenLastCalledWith("/compliance/status");
    await complianceApi.records({ per_page: 20 });
    expect(http.get).toHaveBeenLastCalledWith("/compliance/records", {
      params: { per_page: 20 },
    });
    await complianceApi.reports();
    expect(http.get).toHaveBeenLastCalledWith("/compliance/reports", {
      params: {},
    });
    await complianceApi.submitReport(4);
    expect(http.post).toHaveBeenLastCalledWith("/compliance/reports/4/submit");
    await complianceApi.approveReport(4);
    expect(http.post).toHaveBeenLastCalledWith("/compliance/reports/4/approve");
    await complianceApi.amlSummary();
    expect(http.get).toHaveBeenLastCalledWith("/compliance/aml/summary");
  });

  it("adminApi", async () => {
    await adminApi.users({ per_page: 25 });
    expect(http.get).toHaveBeenLastCalledWith("/admin/users", {
      params: { per_page: 25 },
    });
    await adminApi.updateUserStatus(9, "suspended", "fraud");
    expect(http.put).toHaveBeenLastCalledWith("/admin/users/9/status", {
      status: "suspended",
      reason: "fraud",
    });
    await adminApi.unlockUser(9);
    expect(http.post).toHaveBeenLastCalledWith("/admin/users/9/unlock");
    await adminApi.system();
    expect(http.get).toHaveBeenLastCalledWith("/admin/system");
  });

  it("returns response bodies, not axios envelopes", async () => {
    http.get.mockResolvedValue({ data: { portfolios: [1, 2] } });
    await expect(tradingApi.portfolios()).resolves.toEqual({
      portfolios: [1, 2],
    });
  });
});
