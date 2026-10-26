/* eslint-disable react-refresh/only-export-components */
import type { ReactElement, ReactNode } from "react";
import { render, type RenderOptions } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import type { User } from "@/services/api";

export const sampleUser: User = {
  id: 1,
  uuid: "u-1",
  email: "ada@example.com",
  first_name: "Ada",
  last_name: "Lovelace",
  full_name: "Ada Lovelace",
  phone_number: null,
  status: "active",
  role: "individual",
  is_verified: true,
  is_active: true,
  is_kyc_approved: true,
  is_email_verified: true,
  risk_level: "low",
  created_at: "2024-01-01T00:00:00Z",
  last_login_at: null,
  mfa_enabled: false,
};

/** Renders the current router location so tests can assert on redirects. */
export function LocationProbe() {
  const location = useLocation();
  return (
    <div data-testid="location">
      {location.pathname}
      {location.search}
    </div>
  );
}

interface RouterOptions extends Omit<RenderOptions, "wrapper"> {
  route?: string;
  /** Extra routes rendered next to the element under test. */
  extraRoutes?: ReactNode;
  /** Route pattern the element is mounted on (default: matches everything). */
  path?: string;
}

/**
 * Render `ui` inside a MemoryRouter at `route`. A LocationProbe is rendered
 * alongside so redirects can be asserted via `getByTestId("location")`.
 */
export function renderWithRouter(
  ui: ReactElement,
  { route = "/", path = "*", extraRoutes, ...options }: RouterOptions = {},
) {
  return render(
    <MemoryRouter initialEntries={[route]}>
      <Routes>
        <Route path={path} element={ui} />
        {extraRoutes}
      </Routes>
      <LocationProbe />
    </MemoryRouter>,
    options,
  );
}
