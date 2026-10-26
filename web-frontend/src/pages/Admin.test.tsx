import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import Admin from "@/pages/Admin";
import { adminApi, complianceApi } from "@/services/api";
import { renderWithRouter } from "@/test/utils";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/components/AiModelsPanel", () => ({
  AiModelsPanel: () => <div>ai-models-panel</div>,
  default: () => <div>ai-models-panel</div>,
}));
vi.mock("@/services/api", async (orig) => ({
  ...(await orig<typeof import("@/services/api")>()),
  adminApi: {
    users: vi.fn(),
    system: vi.fn(),
    updateUserStatus: vi.fn(),
    unlockUser: vi.fn(),
  },
  complianceApi: { amlSummary: vi.fn() },
}));

const users = [
  {
    id: 1,
    full_name: "Grace Hopper",
    email: "grace@example.com",
    role: "compliance_officer",
    status: "active",
    is_kyc_approved: true,
    created_at: "2024-01-05T00:00:00Z",
  },
  {
    id: 2,
    full_name: "Alan Turing",
    email: "alan@example.com",
    role: "individual",
    status: "locked",
    is_kyc_approved: false,
    created_at: "2024-02-10T00:00:00Z",
  },
];

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(adminApi.users).mockResolvedValue({ users } as never);
  vi.mocked(adminApi.system).mockResolvedValue({
    users: { total: 1234, active: 1000 },
    trading: { orders: 5678, trades: 910 },
    carbon: { projects: 42, credits: 777 },
  } as never);
  vi.mocked(complianceApi.amlSummary).mockResolvedValue({
    kyc_approval_rate: 87.5,
    open_compliance_issues: 3,
  } as never);
});

describe("Admin page", () => {
  it("shows headline stats and users", async () => {
    renderWithRouter(<Admin />);
    expect(await screen.findByText("Grace Hopper")).toBeInTheDocument();
    expect(adminApi.users).toHaveBeenCalledWith({
      per_page: 25,
      role: undefined,
    });
    expect(screen.getByText("1,234")).toBeInTheDocument();
    expect(screen.getByText("5,678")).toBeInTheDocument();
    expect(screen.getByText("910")).toBeInTheDocument();
    expect(screen.getByText("+87.50%")).toBeInTheDocument();
    expect(screen.getByText("grace@example.com")).toBeInTheDocument();
    expect(screen.getByText("Compliance Officer")).toBeInTheDocument();
    expect(screen.getByText("Jan 5, 2024")).toBeInTheDocument();
  });

  it("shows KYC state per user", async () => {
    renderWithRouter(<Admin />);
    await screen.findByText("Grace Hopper");
    const rows = screen.getAllByRole("row");
    expect(within(rows[1]).getByText("Verified")).toBeInTheDocument();
    expect(within(rows[2]).getByText("Pending")).toBeInTheDocument();
  });

  it("falls back to dashes when stats are unavailable but still lists users", async () => {
    vi.mocked(adminApi.system).mockRejectedValue(new Error("x"));
    vi.mocked(complianceApi.amlSummary).mockRejectedValue(new Error("y"));
    renderWithRouter(<Admin />);
    expect(await screen.findByText("Grace Hopper")).toBeInTheDocument();
    expect(screen.getAllByText("-").length).toBeGreaterThanOrEqual(4);
  });

  it("shows an error and retries when users cannot be loaded", async () => {
    vi.mocked(adminApi.users).mockRejectedValueOnce(new Error("Forbidden"));
    renderWithRouter(<Admin />);
    expect(await screen.findByText("Forbidden")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Grace Hopper")).toBeInTheDocument();
  });

  it("shows an empty state", async () => {
    vi.mocked(adminApi.users).mockResolvedValue({ users: [] } as never);
    renderWithRouter(<Admin />);
    expect(await screen.findByText("No users found")).toBeInTheDocument();
  });

  it("filters users by role", async () => {
    renderWithRouter(<Admin />);
    await screen.findByText("Grace Hopper");
    await userEvent.click(screen.getAllByRole("combobox")[0]);
    await userEvent.click(
      await screen.findByRole("option", { name: "Broker" }),
    );
    await waitFor(() =>
      expect(adminApi.users).toHaveBeenLastCalledWith({
        per_page: 25,
        role: "broker",
      }),
    );
  });

  it("changes a user's status and reloads", async () => {
    vi.mocked(adminApi.updateUserStatus).mockResolvedValue({} as never);
    renderWithRouter(<Admin />);
    await screen.findByText("Grace Hopper");
    // combobox[0] is the role filter; [1] is Grace's status selector.
    await userEvent.click(screen.getAllByRole("combobox")[1]);
    await userEvent.click(
      await screen.findByRole("option", { name: "Suspended" }),
    );
    await waitFor(() =>
      expect(adminApi.updateUserStatus).toHaveBeenCalledWith(1, "suspended"),
    );
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("User status updated."),
    );
    await waitFor(() => expect(adminApi.users).toHaveBeenCalledTimes(2));
  });

  it("reports status update failures", async () => {
    vi.mocked(adminApi.updateUserStatus).mockRejectedValue(
      new Error("Cannot suspend self"),
    );
    renderWithRouter(<Admin />);
    await screen.findByText("Grace Hopper");
    await userEvent.click(screen.getAllByRole("combobox")[1]);
    await userEvent.click(
      await screen.findByRole("option", { name: "Suspended" }),
    );
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Cannot suspend self"),
    );
  });

  it("only offers Unlock for locked accounts", async () => {
    renderWithRouter(<Admin />);
    await screen.findByText("Grace Hopper");
    expect(screen.getAllByRole("button", { name: /^Unlock/ })).toHaveLength(1);
    expect(
      screen.getByRole("button", { name: "Unlock Alan Turing" }),
    ).toBeInTheDocument();
  });

  it("unlocks an account", async () => {
    vi.mocked(adminApi.unlockUser).mockResolvedValue({} as never);
    renderWithRouter(<Admin />);
    await userEvent.click(
      await screen.findByRole("button", { name: "Unlock Alan Turing" }),
    );
    expect(adminApi.unlockUser).toHaveBeenCalledWith(2);
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("User account unlocked."),
    );
  });

  it("reports unlock failures", async () => {
    vi.mocked(adminApi.unlockUser).mockRejectedValue(new Error("Not locked"));
    renderWithRouter(<Admin />);
    await userEvent.click(
      await screen.findByRole("button", { name: "Unlock Alan Turing" }),
    );
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Not locked"));
  });

  it("shows platform details in the Platform tab", async () => {
    renderWithRouter(<Admin />);
    await screen.findByText("Grace Hopper");
    await userEvent.click(screen.getByRole("tab", { name: "Platform" }));
    expect(await screen.findByText("Platform activity")).toBeInTheDocument();
    expect(screen.getByText("Active users")).toBeInTheDocument();
    expect(screen.getByText("1,000")).toBeInTheDocument();
    expect(screen.getByText("42")).toBeInTheDocument();
    expect(screen.getByText("777")).toBeInTheDocument();
  });

  it("hosts the AI models panel", async () => {
    renderWithRouter(<Admin />);
    await screen.findByText("Grace Hopper");
    await userEvent.click(screen.getByRole("tab", { name: "AI models" }));
    expect(await screen.findByText("ai-models-panel")).toBeInTheDocument();
  });
});
