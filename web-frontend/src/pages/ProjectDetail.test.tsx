import { Route } from "react-router-dom";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import ProjectDetail from "@/pages/ProjectDetail";
import { creditsApi, projectsApi } from "@/services/api";
import { renderWithRouter } from "@/test/utils";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/services/api", async (orig) => ({
  ...(await orig<typeof import("@/services/api")>()),
  projectsApi: { credits: vi.fn() },
  creditsApi: { retire: vi.fn() },
}));

const project = {
  id: 7,
  name: "Mangrove Restoration",
  description: "Restoring coastal mangroves.",
  project_type: "blue_carbon",
  verification_status: "verified",
  validation_status: "approved",
  country: "Indonesia",
  region: "Java",
  standard: "VCS",
  available_credits: 3200,
  total_credits_issued: 5000,
  retired_credits: 800,
  estimated_credit_price: 21,
  methodology: "VM0033",
  developer_name: "Coastal Co",
  onchain_project_id: 12,
  project_start_date: "2022-01-10T00:00:00Z",
  completion_percentage: 42.6,
};
const credit = (o: Record<string, unknown> = {}) => ({
  id: 100,
  serial_number: "VCS-001",
  vintage_year: 2023,
  quantity: 500,
  market_price: 20,
  status: "active",
  is_available: true,
  is_tokenized: false,
  blockchain_tx_hash: null,
  ...o,
});

const mount = () =>
  renderWithRouter(<ProjectDetail />, {
    route: "/marketplace/7",
    path: "/marketplace/:id",
    extraRoutes: (
      <Route path="/marketplace" element={<p>marketplace list</p>} />
    ),
  });

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(projectsApi.credits).mockResolvedValue({
    project,
    credits: [credit()],
  } as never);
});

describe("ProjectDetail page", () => {
  it("loads the project by route id and renders details", async () => {
    mount();
    expect(
      await screen.findByRole("heading", { name: "Mangrove Restoration" }),
    ).toBeInTheDocument();
    expect(projectsApi.credits).toHaveBeenCalledWith(7);
    expect(
      screen.getByText("Restoring coastal mangroves."),
    ).toBeInTheDocument();
    expect(screen.getByText("Indonesia, Java")).toBeInTheDocument();
    expect(screen.getByText("VCS")).toBeInTheDocument();
    expect(screen.getByText("VM0033")).toBeInTheDocument();
    expect(screen.getByText("Coastal Co")).toBeInTheDocument();
    expect(screen.getByText("12")).toBeInTheDocument();
    expect(screen.getByText("VCS-001")).toBeInTheDocument();
  });

  it("falls back for missing optional fields", async () => {
    vi.mocked(projectsApi.credits).mockResolvedValue({
      project: { ...project, standard: null, onchain_project_id: null },
      credits: [],
    } as never);
    mount();
    expect(await screen.findByText("Unlisted")).toBeInTheDocument();
    expect(screen.getByText("Not yet registered")).toBeInTheDocument();
    expect(
      screen.getByText("No credit batches listed yet"),
    ).toBeInTheDocument();
  });

  it("shows an error and retries", async () => {
    vi.mocked(projectsApi.credits).mockRejectedValueOnce(
      new Error("Not found"),
    );
    mount();
    expect(await screen.findByText("Not found")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Mangrove Restoration")).toBeInTheDocument();
  });

  it("shows 'Project not found.' when the API returns no project", async () => {
    vi.mocked(projectsApi.credits).mockResolvedValue({ credits: [] } as never);
    mount();
    expect(await screen.findByText("Project not found.")).toBeInTheDocument();
  });

  it("links to the trade desk with the encoded credit type", async () => {
    mount();
    const link = await screen.findByRole("link", {
      name: "Trade this credit type",
    });
    expect(link).toHaveAttribute("href", "/trade?credit_type=blue_carbon");
  });

  it("navigates back to the marketplace", async () => {
    mount();
    await userEvent.click(
      await screen.findByRole("button", { name: /back to marketplace/i }),
    );
    expect(await screen.findByText("marketplace list")).toBeInTheDocument();
  });

  it("only offers Retire for available credits", async () => {
    vi.mocked(projectsApi.credits).mockResolvedValue({
      project,
      credits: [
        credit({ id: 1, serial_number: "A", is_available: true }),
        credit({ id: 2, serial_number: "B", is_available: false }),
      ],
    } as never);
    mount();
    await screen.findByText("B");
    expect(screen.getAllByRole("button", { name: "Retire" })).toHaveLength(1);
  });

  it("shows on-chain status per credit", async () => {
    const hash = "0x1234567890abcdef1234567890abcdef12345678";
    vi.mocked(projectsApi.credits).mockResolvedValue({
      project,
      credits: [
        credit({ id: 1, serial_number: "A" }),
        credit({
          id: 2,
          serial_number: "B",
          is_tokenized: true,
          blockchain_tx_hash: hash,
        }),
      ],
    } as never);
    mount();
    await screen.findByText("B");
    expect(screen.getByText("Not yet on-chain")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /verified on-chain/i }),
    ).toHaveAttribute("href", `https://polygonscan.com/tx/${hash}`);
  });

  describe("retiring a credit", () => {
    it("asks for confirmation and does not retire until confirmed", async () => {
      mount();
      await userEvent.click(
        await screen.findByRole("button", { name: "Retire" }),
      );
      const dialog = await screen.findByRole("alertdialog");
      expect(
        within(dialog).getByText("Retire this credit?"),
      ).toBeInTheDocument();
      expect(within(dialog).getByText(/cannot be undone/i)).toBeInTheDocument();
      expect(creditsApi.retire).not.toHaveBeenCalled();
    });

    it("cancelling keeps the credit", async () => {
      mount();
      await userEvent.click(
        await screen.findByRole("button", { name: "Retire" }),
      );
      await userEvent.click(
        await screen.findByRole("button", { name: "Cancel" }),
      );
      expect(creditsApi.retire).not.toHaveBeenCalled();
      await waitFor(() =>
        expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument(),
      );
    });

    it("retires after confirmation, notifies and reloads", async () => {
      vi.mocked(creditsApi.retire).mockResolvedValue({} as never);
      mount();
      await userEvent.click(
        await screen.findByRole("button", { name: "Retire" }),
      );
      await userEvent.click(
        await screen.findByRole("button", { name: "Retire credit" }),
      );
      expect(creditsApi.retire).toHaveBeenCalledWith(100);
      await waitFor(() =>
        expect(toast.success).toHaveBeenCalledWith(
          "Credit retired permanently.",
        ),
      );
      await waitFor(() => expect(projectsApi.credits).toHaveBeenCalledTimes(2));
    });

    it("reports failures", async () => {
      vi.mocked(creditsApi.retire).mockRejectedValue(
        new Error("Already retired"),
      );
      mount();
      await userEvent.click(
        await screen.findByRole("button", { name: "Retire" }),
      );
      await userEvent.click(
        await screen.findByRole("button", { name: "Retire credit" }),
      );
      await waitFor(() =>
        expect(toast.error).toHaveBeenCalledWith("Already retired"),
      );
    });
  });
});
