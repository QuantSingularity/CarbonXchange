import { setSessionExpiredHandler } from "../../services/api";

jest.mock("../../services/api", () => ({
  setSessionExpiredHandler: jest.fn(),
  authApi: {},
  tokenStorage: {},
  apiErrorMessage: jest.fn(),
}));

describe("store", () => {
  it("exposes the auth reducer under `auth`", () => {
    const store = require("../../store").default;
    expect(Object.keys(store.getState())).toEqual(["auth"]);
    expect(store.getState().auth.user).toBeNull();
  });

  it("registers a session-expired handler that logs the user out of state", () => {
    const store = require("../../store").default;
    const { loginUser } = require("../../store/slices/authSlice");

    expect(setSessionExpiredHandler).toHaveBeenCalledTimes(1);
    const handler = setSessionExpiredHandler.mock.calls[0][0];

    store.dispatch({
      type: loginUser.fulfilled.type,
      payload: { id: 1 },
    });
    expect(store.getState().auth.user).toEqual({ id: 1 });

    handler();
    expect(store.getState().auth.user).toBeNull();
  });
});
