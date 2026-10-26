import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import Home from "@/pages/Home";
import { renderWithRouter } from "@/test/utils";

describe("Home page", () => {
  it("renders a single top-level heading", () => {
    renderWithRouter(<Home />);
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
  });

  it("links to registration, the marketplace and sign in", () => {
    renderWithRouter(<Home />);
    const hrefs = screen
      .getAllByRole("link")
      .map((a) => a.getAttribute("href"));
    expect(hrefs).toContain("/register");
    expect(hrefs).toContain("/marketplace");
    expect(hrefs).toContain("/login");
  });

  it("only links to routes that exist in the app", () => {
    renderWithRouter(<Home />);
    const known = new Set([
      "/register",
      "/marketplace",
      "/login",
      "/dashboard",
    ]);
    screen
      .getAllByRole("link")
      .map((a) => a.getAttribute("href") as string)
      .filter((h) => h.startsWith("/"))
      .forEach((h) =>
        expect(known.has(h.split("#")[0] || "/") || h === "/").toBe(true),
      );
  });

  it("exposes anchor targets used by the public navigation", () => {
    const { container } = renderWithRouter(<Home />);
    expect(container.querySelector("#how-it-works")).toBeInTheDocument();
    expect(container.querySelector("#compliance")).toBeInTheDocument();
  });
});
