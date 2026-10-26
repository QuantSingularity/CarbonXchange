import { configureStore } from "@reduxjs/toolkit";
import authReducer, {
  bootstrapAuth,
  loginUser,
  logoutUser,
  refreshCurrentUser,
  registerUser,
  resetAuthError,
  sessionExpired,
} from "../../store/slices/authSlice";
import { authApi, tokenStorage } from "../../services/api";

jest.mock("../../services/api", () => ({
  authApi: {
    login: jest.fn(),
    register: jest.fn(),
    logout: jest.fn(),
    me: jest.fn(),
  },
  tokenStorage: { getAccess: jest.fn(), clear: jest.fn() },
  apiErrorMessage: jest.fn((err, fallback) => err?.message || fallback),
}));

const user = { id: 1, first_name: "Ada" };
const makeStore = () => configureStore({ reducer: { auth: authReducer } });

beforeEach(() => {
  jest.clearAllMocks();
});

describe("initial state", () => {
  it("starts in the bootstrapping state with no user", () => {
    expect(authReducer(undefined, { type: "@@INIT" })).toEqual({
      user: null,
      isBootstrapping: true,
      isLoading: false,
      error: null,
    });
  });
});

describe("plain reducers", () => {
  it("resetAuthError clears the error", () => {
    const state = authReducer(
      { user: null, isBootstrapping: false, isLoading: false, error: "bad" },
      resetAuthError(),
    );
    expect(state.error).toBeNull();
  });

  it("sessionExpired drops the user", () => {
    const state = authReducer(
      { user, isBootstrapping: false, isLoading: false, error: null },
      sessionExpired(),
    );
    expect(state.user).toBeNull();
  });
});

describe("loginUser", () => {
  it("sets loading while pending", () => {
    const state = authReducer(
      { user: null, isBootstrapping: false, isLoading: false, error: "old" },
      loginUser.pending("id", { email: "a", password: "b" }),
    );
    expect(state.isLoading).toBe(true);
    expect(state.error).toBeNull();
  });

  it("stores the user on success", async () => {
    authApi.login.mockResolvedValue({ user });
    const store = makeStore();
    await store.dispatch(loginUser({ email: "a@b.co", password: "pw" }));
    expect(authApi.login).toHaveBeenCalledWith("a@b.co", "pw");
    expect(store.getState().auth.user).toEqual(user);
    expect(store.getState().auth.isLoading).toBe(false);
  });

  it("stores the server message on failure", async () => {
    authApi.login.mockRejectedValue(new Error("Invalid credentials"));
    const store = makeStore();
    await store.dispatch(loginUser({ email: "a@b.co", password: "x" }));
    expect(store.getState().auth.error).toBe("Invalid credentials");
    expect(store.getState().auth.user).toBeNull();
    expect(store.getState().auth.isLoading).toBe(false);
  });

  it("falls back to a friendly message when the error has none", async () => {
    authApi.login.mockRejectedValue({});
    const store = makeStore();
    await store.dispatch(loginUser({ email: "a@b.co", password: "x" }));
    expect(store.getState().auth.error).toBe("Incorrect email or password.");
  });
});

describe("registerUser", () => {
  it("stores the user on success", async () => {
    authApi.register.mockResolvedValue({ user });
    const store = makeStore();
    const payload = { email: "a@b.co", password: "Pw1!aaaa" };
    await store.dispatch(registerUser(payload));
    expect(authApi.register).toHaveBeenCalledWith(payload);
    expect(store.getState().auth.user).toEqual(user);
  });

  it("stores an error on failure", async () => {
    authApi.register.mockRejectedValue(new Error("Email taken"));
    const store = makeStore();
    await store.dispatch(registerUser({}));
    expect(store.getState().auth.error).toBe("Email taken");
    expect(store.getState().auth.isLoading).toBe(false);
  });

  it("sets loading while pending", () => {
    const state = authReducer(undefined, registerUser.pending("id", {}));
    expect(state.isLoading).toBe(true);
  });
});

describe("logoutUser", () => {
  it("clears the user", async () => {
    authApi.logout.mockResolvedValue();
    const store = makeStore();
    store.dispatch({ type: loginUser.fulfilled.type, payload: user });
    await store.dispatch(logoutUser());
    expect(authApi.logout).toHaveBeenCalled();
    expect(store.getState().auth.user).toBeNull();
  });
});

describe("bootstrapAuth", () => {
  it("resolves to null without calling the API when no token is stored", async () => {
    tokenStorage.getAccess.mockResolvedValue(null);
    const store = makeStore();
    await store.dispatch(bootstrapAuth());
    expect(authApi.me).not.toHaveBeenCalled();
    expect(store.getState().auth.user).toBeNull();
    expect(store.getState().auth.isBootstrapping).toBe(false);
  });

  it("loads the current user when a token exists", async () => {
    tokenStorage.getAccess.mockResolvedValue("tok");
    authApi.me.mockResolvedValue(user);
    const store = makeStore();
    await store.dispatch(bootstrapAuth());
    expect(store.getState().auth.user).toEqual(user);
    expect(store.getState().auth.isBootstrapping).toBe(false);
  });

  it("clears stored tokens and ends bootstrapping when the token is rejected", async () => {
    tokenStorage.getAccess.mockResolvedValue("tok");
    authApi.me.mockRejectedValue(new Error("expired"));
    const store = makeStore();
    await store.dispatch(bootstrapAuth());
    expect(tokenStorage.clear).toHaveBeenCalled();
    expect(store.getState().auth.user).toBeNull();
    expect(store.getState().auth.isBootstrapping).toBe(false);
  });

  it("flags bootstrapping while pending", () => {
    const state = authReducer(
      { user: null, isBootstrapping: false, isLoading: false, error: null },
      bootstrapAuth.pending("id"),
    );
    expect(state.isBootstrapping).toBe(true);
  });
});

describe("refreshCurrentUser", () => {
  it("replaces the user with fresh data", async () => {
    authApi.me.mockResolvedValue({ ...user, first_name: "Grace" });
    const store = makeStore();
    await store.dispatch(refreshCurrentUser());
    expect(store.getState().auth.user.first_name).toBe("Grace");
  });

  it("keeps the existing user when the refresh fails", async () => {
    authApi.me.mockRejectedValue(new Error("offline"));
    const store = makeStore();
    store.dispatch({ type: loginUser.fulfilled.type, payload: user });
    await store.dispatch(refreshCurrentUser());
    expect(store.getState().auth.user).toEqual(user);
  });
});
