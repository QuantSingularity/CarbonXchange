import { Route } from "react-router-dom";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppShell } from "@/components/layout/AppShell";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { useAuth } from "@/contexts/AuthContext";
import { LocationProbe, sampleUser } from "@/test/utils";

vi.mock("@/contexts/AuthContext", () => ({ useAuth: vi.fn() }));
vi.mock("@/components/ThemeToggle", () => ({
  ThemeToggle: () => <button>theme</button>,
}));

const logout = vi.fn();
const mockAuth = (role = "individual", extra: Record<string, unknown> = {}) =>
  vi.mocked(useAuth).mockReturnValue({
    user: { ...sampleUser, role },
    isAuthenticated: true,
    logout,
    ...extra,
  } as unknown as ReturnType<typeof useAuth>);

beforeEach(() => {
  vi.resetAllMocks();
  logout.mockResolvedValue(undefined);
  mockAuth();
});

function mountShell(route = "/dashboard") {
  return render(
    <MemoryRouter initialEntries={[route]}>
      <Routes>
        <Route element={<AppShell />}>
          <Route path="/dashboard" element={<p>dashboard content</p>} />
          <Route path="/profile" element={<p>profile content</p>} />
          <Route path="/compliance" element={<p>compliance content</p>} />
        </Route>
        <Route path="/" element={<p>home</p>} />
      </Routes>
      <LocationProbe />
    </MemoryRouter>,
  );
}

describe("AppShell", () => {
  it("renders the routed page in the main area", () => {
    mountShell();
    expect(screen.getByText("dashboard content")).toBeInTheDocument();
  });

  it("lists the primary navigation", () => {
    mountShell();
    const nav = screen.getAllByRole("navigation")[0];
    [
      ["Dashboard", "/dashboard"],
      ["Marketplace", "/marketplace"],
      ["Trade", "/trade"],
      ["Orders", "/orders"],
      ["Portfolio", "/portfolio"],
      ["Transactions", "/transactions"],
      ["Compliance", "/compliance"],
      ["Profile & settings", "/profile"],
    ].forEach(([label, href]) =>
      expect(within(nav).getByRole("link", { name: label })).toHaveAttribute(
        "href",
        href,
      ),
    );
  });

  it("highlights the active route", () => {
    mountShell("/dashboard");
    const nav = screen.getAllByRole("navigation")[0];
    expect(
      within(nav).getByRole("link", { name: "Dashboard" }).className,
    ).toContain("text-rail-accent");
    expect(
      within(nav).getByRole("link", { name: "Orders" }).className,
    ).not.toContain("bg-rail-accent/15");
  });

  it("hides the admin console from regular users", () => {
    mountShell();
    expect(
      screen.queryByRole("link", { name: "Admin console" }),
    ).not.toBeInTheDocument();
  });

  it.each(["admin", "compliance_officer", "auditor"])(
    "shows the admin console to %s",
    (role) => {
      mockAuth(role);
      mountShell();
      expect(
        screen.getByRole("link", { name: "Admin console" }),
      ).toHaveAttribute("href", "/admin");
    },
  );

  it("shows the user's initials and first name", () => {
    mountShell();
    expect(screen.getByText("AL")).toBeInTheDocument();
    expect(screen.getByText("Ada")).toBeInTheDocument();
  });

  it("opens and closes the mobile menu", async () => {
    mountShell();
    expect(screen.getAllByRole("navigation")).toHaveLength(1);
    await userEvent.click(screen.getByRole("button", { name: "Open menu" }));
    expect(screen.getAllByRole("navigation")).toHaveLength(2);
    await userEvent.click(screen.getByRole("button", { name: "Close menu" }));
    expect(screen.getAllByRole("navigation")).toHaveLength(1);
  });

  it("closes the mobile menu after navigating", async () => {
    mountShell();
    await userEvent.click(screen.getByRole("button", { name: "Open menu" }));
    const mobileNav = screen.getAllByRole("navigation")[1];
    await userEvent.click(
      within(mobileNav).getByRole("link", { name: "Compliance" }),
    );
    expect(await screen.findByText("compliance content")).toBeInTheDocument();
    expect(screen.getAllByRole("navigation")).toHaveLength(1);
  });

  it("offers account actions in the user menu", async () => {
    mountShell();
    await userEvent.click(screen.getByText("Ada"));
    expect(await screen.findByText("ada@example.com")).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("menuitem", { name: /profile & settings/i }),
    );
    expect(await screen.findByText("profile content")).toBeInTheDocument();
  });

  it("signs out and returns to the home page", async () => {
    mountShell();
    await userEvent.click(screen.getByText("Ada"));
    await userEvent.click(
      await screen.findByRole("menuitem", { name: /sign out/i }),
    );
    expect(logout).toHaveBeenCalledTimes(1);
    expect(await screen.findByText("home")).toBeInTheDocument();
    expect(screen.getByTestId("location")).toHaveTextContent("/");
  });
});

describe("PublicLayout", () => {
  const mountPublic = () =>
    render(
      <MemoryRouter initialEntries={["/"]}>
        <Routes>
          <Route element={<PublicLayout />}>
            <Route path="/" element={<p>public page</p>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

  it("renders the routed page and primary links", () => {
    vi.mocked(useAuth).mockReturnValue({ isAuthenticated: false } as ReturnType<
      typeof useAuth
    >);
    mountPublic();
    expect(screen.getByText("public page")).toBeInTheDocument();
    expect(
      screen.getAllByRole("link", { name: "Marketplace" })[0],
    ).toHaveAttribute("href", "/marketplace");
  });

  it("offers sign in and sign up to anonymous visitors", () => {
    vi.mocked(useAuth).mockReturnValue({ isAuthenticated: false } as ReturnType<
      typeof useAuth
    >);
    mountPublic();
    expect(screen.getAllByRole("link", { name: "Sign in" })[0]).toHaveAttribute(
      "href",
      "/login",
    );
    expect(
      screen.getAllByRole("link", { name: "Get started" })[0],
    ).toHaveAttribute("href", "/register");
    expect(
      screen.queryByRole("link", { name: /go to dashboard/i }),
    ).not.toBeInTheDocument();
  });

  it("offers the dashboard to signed-in users", () => {
    vi.mocked(useAuth).mockReturnValue({ isAuthenticated: true } as ReturnType<
      typeof useAuth
    >);
    mountPublic();
    expect(
      screen.getAllByRole("link", { name: /go to dashboard/i })[0],
    ).toHaveAttribute("href", "/dashboard");
    expect(
      screen.queryByRole("link", { name: "Get started" }),
    ).not.toBeInTheDocument();
  });

  it("toggles the mobile menu", async () => {
    vi.mocked(useAuth).mockReturnValue({ isAuthenticated: false } as ReturnType<
      typeof useAuth
    >);
    mountPublic();
    const before = screen.getAllByRole("link", { name: "Marketplace" }).length;
    await userEvent.click(screen.getByRole("button", { name: "Toggle menu" }));
    expect(
      screen.getAllByRole("link", { name: "Marketplace" }).length,
    ).toBeGreaterThan(before);
    await userEvent.click(screen.getByRole("button", { name: "Toggle menu" }));
    expect(screen.getAllByRole("link", { name: "Marketplace" })).toHaveLength(
      before,
    );
  });
});
