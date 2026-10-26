import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import Marketplace from "@/pages/Marketplace";
import { projectsApi } from "@/services/api";
import { renderWithRouter } from "@/test/utils";

vi.mock("@/services/api", async (orig) => ({
  ...(await orig<typeof import("@/services/api")>()),
  projectsApi: { list: vi.fn() },
}));

const projects = [
  {
    id: 1,
    name: "Amazon Reforestation",
    country: "Brazil",
    region: "Para",
    description: "Replanting",
    project_type: "reforestation",
    standard: "VCS",
    verification_status: "verified",
    completion_percentage: 42.6,
    estimated_credit_price: 18.5,
    available_credits: 12000,
  },
  {
    id: 2,
    name: "Gobi Wind Farm",
    country: "Mongolia",
    region: null,
    description: "Wind",
    project_type: "renewable_energy",
    standard: null,
    verification_status: "pending",
    completion_percentage: 0,
    estimated_credit_price: null,
    available_credits: 500,
  },
];

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(projectsApi.list).mockResolvedValue({
    projects,
    pages: 1,
  } as never);
});

describe("Marketplace page", () => {
  it("lists projects with key facts", async () => {
    renderWithRouter(<Marketplace />);
    expect(await screen.findByText("Amazon Reforestation")).toBeInTheDocument();
    expect(projectsApi.list).toHaveBeenCalledWith({
      page: 1,
      per_page: 12,
      type: undefined,
    });
    expect(screen.getByText("Brazil, Para")).toBeInTheDocument();
    expect(screen.getByText("VCS")).toBeInTheDocument();
    expect(screen.getByText("43%")).toBeInTheDocument();
    expect(screen.getByText("$18.50")).toBeInTheDocument();
    expect(screen.getByText("12,000")).toBeInTheDocument();
  });

  it("falls back for missing optional fields", async () => {
    renderWithRouter(<Marketplace />);
    await screen.findByText("Gobi Wind Farm");
    expect(screen.getByText("Unlisted standard")).toBeInTheDocument();
    expect(screen.getByText("-")).toBeInTheDocument();
    expect(screen.getByText("Mongolia")).toBeInTheDocument();
  });

  it("links each card to its project page", async () => {
    renderWithRouter(<Marketplace />);
    const link = (await screen.findByText("Gobi Wind Farm")).closest("a");
    expect(link).toHaveAttribute("href", "/marketplace/2");
  });

  it("filters by name or country, case-insensitively", async () => {
    renderWithRouter(<Marketplace />);
    await screen.findByText("Amazon Reforestation");
    const search = screen.getByPlaceholderText(/search by project name/i);

    await userEvent.type(search, "GOBI");
    expect(screen.queryByText("Amazon Reforestation")).not.toBeInTheDocument();
    expect(screen.getByText("Gobi Wind Farm")).toBeInTheDocument();

    await userEvent.clear(search);
    await userEvent.type(search, "brazil");
    expect(screen.getByText("Amazon Reforestation")).toBeInTheDocument();
    expect(screen.queryByText("Gobi Wind Farm")).not.toBeInTheDocument();
  });

  it("shows an empty state when nothing matches", async () => {
    renderWithRouter(<Marketplace />);
    await screen.findByText("Amazon Reforestation");
    await userEvent.type(
      screen.getByPlaceholderText(/search by project name/i),
      "zzz",
    );
    expect(screen.getByText("No projects found")).toBeInTheDocument();
  });

  it("requests a project type chosen from the dropdown", async () => {
    renderWithRouter(<Marketplace />);
    await screen.findByText("Amazon Reforestation");
    await userEvent.click(screen.getByRole("combobox"));
    await userEvent.click(
      await screen.findByRole("option", { name: "Blue Carbon" }),
    );
    await waitFor(() =>
      expect(projectsApi.list).toHaveBeenLastCalledWith({
        page: 1,
        per_page: 12,
        type: "blue_carbon",
      }),
    );
  });

  it("shows an error with retry", async () => {
    vi.mocked(projectsApi.list).mockRejectedValueOnce(
      new Error("Gateway timeout"),
    );
    renderWithRouter(<Marketplace />);
    expect(await screen.findByText("Gateway timeout")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Amazon Reforestation")).toBeInTheDocument();
  });

  it("paginates", async () => {
    vi.mocked(projectsApi.list).mockResolvedValue({
      projects,
      pages: 2,
    } as never);
    renderWithRouter(<Marketplace />);
    await screen.findByText("Amazon Reforestation");
    await userEvent.click(screen.getByRole("button", { name: "2" }));
    await waitFor(() =>
      expect(projectsApi.list).toHaveBeenLastCalledWith(
        expect.objectContaining({ page: 2 }),
      ),
    );
  });
});
