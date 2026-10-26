import { Route } from "react-router-dom";
import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GuestRoute, ProtectedRoute } from "@/components/ProtectedRoute";
import { useAuth } from "@/contexts/AuthContext";
import { renderWithRouter, sampleUser } from "@/test/utils";

vi.mock("@/contexts/AuthContext", () => ({ useAuth: vi.fn() }));

const auth = (overrides: Record<string, unknown> = {}) =>
  vi.mocked(useAuth).mockReturnValue({
    user: null,
    isAuthenticated: false,
    isLoading: false,
    ...overrides,
  } as ReturnType<typeof useAuth>);

beforeEach(() => vi.resetAllMocks());

describe("ProtectedRoute", () => {
  it("shows a loader while the session is being restored", () => {
    auth({ isLoading: true });
    const { container } = renderWithRouter(
      <ProtectedRoute>
        <p>secret</p>
      </ProtectedRoute>,
      { route: "/dashboard" },
    );
    expect(screen.queryByText("secret")).not.toBeInTheDocument();
    expect(container.querySelector(".animate-spin")).toBeInTheDocument();
    expect(screen.getByTestId("location")).toHaveTextContent("/dashboard");
  });

  it("redirects anonymous visitors to /login", () => {
    auth();
    renderWithRouter(
      <ProtectedRoute>
        <p>secret</p>
      </ProtectedRoute>,
      {
        route: "/dashboard",
        path: "/dashboard",
        extraRoutes: <Route path="/login" element={<p>login page</p>} />,
      },
    );
    expect(screen.getByText("login page")).toBeInTheDocument();
    expect(screen.getByTestId("location")).toHaveTextContent("/login");
  });

  it("renders children for authenticated users", () => {
    auth({ isAuthenticated: true, user: sampleUser });
    renderWithRouter(
      <ProtectedRoute>
        <p>secret</p>
      </ProtectedRoute>,
    );
    expect(screen.getByText("secret")).toBeInTheDocument();
  });

  it("allows users whose role is listed", () => {
    auth({ isAuthenticated: true, user: { ...sampleUser, role: "admin" } });
    renderWithRouter(
      <ProtectedRoute roles={["admin", "auditor"]}>
        <p>admin area</p>
      </ProtectedRoute>,
    );
    expect(screen.getByText("admin area")).toBeInTheDocument();
  });

  it("redirects users without the required role to the dashboard", () => {
    auth({ isAuthenticated: true, user: sampleUser });
    renderWithRouter(
      <ProtectedRoute roles={["admin"]}>
        <p>admin area</p>
      </ProtectedRoute>,
      {
        route: "/admin",
        path: "/admin",
        extraRoutes: <Route path="/dashboard" element={<p>dash</p>} />,
      },
    );
    expect(screen.queryByText("admin area")).not.toBeInTheDocument();
    expect(screen.getByText("dash")).toBeInTheDocument();
  });
});

describe("GuestRoute", () => {
  it("shows a loader while loading", () => {
    auth({ isLoading: true });
    const { container } = renderWithRouter(
      <GuestRoute>
        <p>login form</p>
      </GuestRoute>,
    );
    expect(screen.queryByText("login form")).not.toBeInTheDocument();
    expect(container.querySelector(".animate-spin")).toBeInTheDocument();
  });

  it("renders children for anonymous visitors", () => {
    auth();
    renderWithRouter(
      <GuestRoute>
        <p>login form</p>
      </GuestRoute>,
    );
    expect(screen.getByText("login form")).toBeInTheDocument();
  });

  it("bounces signed-in users to the dashboard", () => {
    auth({ isAuthenticated: true, user: sampleUser });
    renderWithRouter(
      <GuestRoute>
        <p>login form</p>
      </GuestRoute>,
      {
        route: "/login",
        path: "/login",
        extraRoutes: <Route path="/dashboard" element={<p>dash</p>} />,
      },
    );
    expect(screen.getByText("dash")).toBeInTheDocument();
    expect(screen.queryByText("login form")).not.toBeInTheDocument();
  });
});
