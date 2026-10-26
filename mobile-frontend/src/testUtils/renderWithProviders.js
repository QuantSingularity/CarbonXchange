import React from "react";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import { render } from "@testing-library/react-native";
import authReducer from "../store/slices/authSlice";

export const sampleUser = {
  id: 1,
  email: "ada@example.com",
  first_name: "Ada",
  last_name: "Lovelace",
  full_name: "Ada Lovelace",
  role: "individual",
  is_email_verified: true,
  profile: {
    occupation: "Analyst",
    employer: "Analytical Engines",
    country_of_residence: "GB",
    address: { city: "London" },
  },
};

export function makeStore(authState = {}) {
  return configureStore({
    reducer: { auth: authReducer },
    preloadedState: {
      auth: {
        user: null,
        isBootstrapping: false,
        isLoading: false,
        error: null,
        ...authState,
      },
    },
  });
}

/** Render with a real Redux store seeded with `authState`. */
export function renderWithStore(ui, { authState, store } = {}) {
  const theStore = store || makeStore(authState);
  const utils = render(<Provider store={theStore}>{ui}</Provider>);
  return { ...utils, store: theStore };
}

/** Resolve all pending promise callbacks (microtasks) inside act. */
export async function flushPromises() {
  await new Promise((resolve) => setImmediate(resolve));
}
