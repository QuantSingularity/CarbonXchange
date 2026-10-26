import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "@/App";
import { useAuth } from "@/contexts/AuthContext";
import { sampleUser } from "@/test/utils";

vi.mock("@/contexts/AuthContext", () => ({
  AuthProvider: ({ children }: { children: React.ReactNode }) => (
    <>{children}</>
  ),
  useAuth: vi.fn(),
}));

// Each page is replaced by a stub: this suite verifies routing, not pages.
const { stub } = vi.hoisted(() => ({
  stub: (name: string) => ({
    default: () => <p>{name} page</p>,
  }),
}));
vi.mock("@/pages/Home", () => stub("Home"));
vi.mock("@/pages/Login", () => stub("Login"));
vi.mock("@/pages/Register", () => stub("Register"));
vi.mock("@/pages/Dashboard", () => stub("Dashboard"));
vi.mock("@/pages/Marketplace", () => stub("Marketplace"));
vi.mock("@/pages/ProjectDetail", () => stub("ProjectDetail"));
vi.mock("@/pages/Trade", () => stub("Trade"));
vi.mock("@/pages/Orders", () => stub("Orders"));
vi.mock("@/pages/Portfolio", () => stub("Portfolio"));
vi.mock("@/pages/Transactions", () => stub("Transactions"));
vi.mock("@/pages/Compliance", () => stub("Compliance"));
vi.mock("@/pages/Profile", () => stub("Profile"));
vi.mock("@/pages/Admin", () => stub("Admin"));
vi.mock("@/components/ui/sonner", () => ({ Toaster: () => null }));

const signedOut = () =>
  vi.mocked(useAuth).mockReturnValue({
    user: null,
    isAuthenticated: false,
    isLoading: false,
  } as unknown as ReturnType<typeof useAuth>);

const signedIn = (role = "individual") =>
  vi.mocked(useAuth).mockReturnValue({
    user: { ...sampleUser, role },
    isAuthenticated: true,
    isLoading: false,
    logout: vi.fn(),
  } as unknown as ReturnType<typeof useAuth>);

const visit = (path: string) => {
  window.history.pushState({}, "", path);
  return render(<App />);
};

beforeEach(() => {
  vi.resetAllMocks();
});

describe("App routing: anonymous visitors", () => {
  beforeEach(signedOut);

  it.each([
    ["/", "Home"],
    ["/login", "Login"],
    ["/register", "Register"],
  ])("serves %s publicly", (path, name) => {
    visit(path);
    expect(screen.getByText(`${name} page`)).toBeInTheDocument();
  });

  it.each([
    "/dashboard",
    "/marketplace",
    "/marketplace/3",
    "/trade",
    "/orders",
    "/portfolio",
    "/transactions",
    "/compliance",
    "/profile",
    "/admin",
  ])("redirects %s to the login page", (path) => {
    visit(path);
    expect(screen.getByText("Login page")).toBeInTheDocument();
    expect(window.location.pathname).toBe("/login");
  });

  it("shows the 404 page for unknown URLs", () => {
    visit("/definitely-not-a-page");
    expect(screen.getByText("Error 404")).toBeInTheDocument();
  });
});

describe("App routing: signed-in users", () => {
  beforeEach(() => signedIn());

  it.each([
    ["/dashboard", "Dashboard"],
    ["/marketplace", "Marketplace"],
    ["/marketplace/3", "ProjectDetail"],
    ["/trade", "Trade"],
    ["/orders", "Orders"],
    ["/portfolio", "Portfolio"],
    ["/transactions", "Transactions"],
    ["/compliance", "Compliance"],
    ["/profile", "Profile"],
  ])("serves %s inside the app shell", (path, name) => {
    visit(path);
    expect(screen.getByText(`${name} page`)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Open menu" }),
    ).toBeInTheDocument();
  });

  it.each(["/login", "/register"])("bounces %s to the dashboard", (path) => {
    visit(path);
    expect(screen.getByText("Dashboard page")).toBeInTheDocument();
    expect(window.location.pathname).toBe("/dashboard");
  });

  it("keeps regular users out of /admin", () => {
    visit("/admin");
    expect(screen.queryByText("Admin page")).not.toBeInTheDocument();
    expect(screen.getByText("Dashboard page")).toBeInTheDocument();
  });

  it.each(["admin", "compliance_officer", "auditor"])(
    "lets %s into /admin",
    (role) => {
      signedIn(role);
      visit("/admin");
      expect(screen.getByText("Admin page")).toBeInTheDocument();
    },
  );
});

describe("App routing: session restore", () => {
  it("shows a loader instead of redirecting while the session is restored", () => {
    vi.mocked(useAuth).mockReturnValue({
      user: null,
      isAuthenticated: false,
      isLoading: true,
    } as unknown as ReturnType<typeof useAuth>);
    const { container } = visit("/dashboard");
    expect(container.querySelector(".animate-spin")).toBeInTheDocument();
    expect(window.location.pathname).toBe("/dashboard");
  });
});
