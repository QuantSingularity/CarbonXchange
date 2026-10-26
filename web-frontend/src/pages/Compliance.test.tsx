import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import Compliance from "@/pages/Compliance";
import { useAuth } from "@/contexts/AuthContext";
import { complianceApi } from "@/services/api";
import { renderWithRouter, sampleUser } from "@/test/utils";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: vi.fn() }));
vi.mock("@/services/api", async (orig) => ({
  ...(await orig<typeof import("@/services/api")>()),
  complianceApi: {
    myStatus: vi.fn(),
    records: vi.fn(),
    reports: vi.fn(),
    submitReport: vi.fn(),
    approveReport: vi.fn(),
  },
}));

const record = {
  id: 1,
  record_id: "CMP-1",
  framework: "eu_ets",
  rule_description: "Annual surrender obligation",
  status: "open",
  risk_level: "high",
  due_date: "2024-12-31T00:00:00Z",
};
const report = (o: Record<string, unknown> = {}) => ({
  id: 5,
  report_id: "RPT-5",
  title: "Q3 Emissions",
  report_type: "annual_summary",
  framework: "eu_ets",
  status: "draft",
  due_date: "2024-10-31T00:00:00Z",
  ...o,
});

const as = (role: string) =>
  vi.mocked(useAuth).mockReturnValue({
    user: { ...sampleUser, role },
  } as ReturnType<typeof useAuth>);

beforeEach(() => {
  vi.resetAllMocks();
  as("individual");
  vi.mocked(complianceApi.myStatus).mockResolvedValue({
    is_kyc_approved: true,
    kyc_status: "approved",
    risk_level: "low",
    trading_enabled: true,
  } as never);
  vi.mocked(complianceApi.records).mockResolvedValue({
    records: [record],
  } as never);
  vi.mocked(complianceApi.reports).mockResolvedValue({
    reports: [report()],
  } as never);
});

describe("Compliance page: status", () => {
  it("shows a verified banner and trading status", async () => {
    renderWithRouter(<Compliance />);
    expect(await screen.findByText("Identity verified")).toBeInTheDocument();
    expect(screen.getByText(/KYC status: Approved/)).toHaveTextContent(
      "Risk tier: Low",
    );
    expect(screen.getByText("Trading enabled")).toBeInTheDocument();
  });

  it("shows a pending banner and disabled trading", async () => {
    vi.mocked(complianceApi.myStatus).mockResolvedValue({
      is_kyc_approved: false,
      kyc_status: "under_review",
      risk_level: "medium",
      trading_enabled: false,
    } as never);
    renderWithRouter(<Compliance />);
    expect(await screen.findByText("Verification pending")).toBeInTheDocument();
    expect(screen.getByText("Trading disabled")).toBeInTheDocument();
    expect(screen.getByText(/Under Review/)).toBeInTheDocument();
  });

  it("shows an error and retries", async () => {
    vi.mocked(complianceApi.myStatus).mockRejectedValueOnce(
      new Error("Forbidden"),
    );
    renderWithRouter(<Compliance />);
    expect(await screen.findByText("Forbidden")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Identity verified")).toBeInTheDocument();
  });
});

describe("Compliance page: records", () => {
  it("lists records", async () => {
    renderWithRouter(<Compliance />);
    expect(await screen.findByText("CMP-1")).toBeInTheDocument();
    expect(complianceApi.records).toHaveBeenCalledWith({ per_page: 20 });
    expect(screen.getByText("Eu Ets")).toBeInTheDocument();
    expect(screen.getByText("Annual surrender obligation")).toBeInTheDocument();
    expect(screen.getByText("High")).toBeInTheDocument();
    expect(screen.getByText("Dec 31, 2024")).toBeInTheDocument();
  });

  it("shows placeholders for missing due dates and risk", async () => {
    vi.mocked(complianceApi.records).mockResolvedValue({
      records: [{ ...record, due_date: null, risk_level: null }],
    } as never);
    renderWithRouter(<Compliance />);
    await screen.findByText("CMP-1");
    expect(screen.getByText("-")).toBeInTheDocument();
    expect(screen.getByText("--")).toBeInTheDocument();
  });

  it("shows an empty state", async () => {
    vi.mocked(complianceApi.records).mockResolvedValue({
      records: [],
    } as never);
    renderWithRouter(<Compliance />);
    expect(
      await screen.findByText("No compliance records"),
    ).toBeInTheDocument();
  });
});

describe("Compliance page: regulatory reports (staff)", () => {
  const openReports = async () => {
    await userEvent.click(
      await screen.findByRole("tab", { name: "Regulatory reports" }),
    );
  };

  it("hides the reports tab and never fetches reports for regular users", async () => {
    renderWithRouter(<Compliance />);
    await screen.findByText("CMP-1");
    expect(
      screen.queryByRole("tab", { name: "Regulatory reports" }),
    ).not.toBeInTheDocument();
    expect(complianceApi.reports).not.toHaveBeenCalled();
  });

  it.each(["admin", "compliance_officer", "auditor"])(
    "shows the reports tab for %s",
    async (role) => {
      as(role);
      renderWithRouter(<Compliance />);
      await openReports();
      expect(await screen.findByText("Q3 Emissions")).toBeInTheDocument();
      expect(complianceApi.reports).toHaveBeenCalledWith({ per_page: 20 });
      expect(screen.getByText("Annual Summary")).toBeInTheDocument();
    },
  );

  it("shows an empty state when there are no reports", async () => {
    as("admin");
    vi.mocked(complianceApi.reports).mockResolvedValue({
      reports: [],
    } as never);
    renderWithRouter(<Compliance />);
    await openReports();
    expect(await screen.findByText("No reports yet")).toBeInTheDocument();
  });

  it("submits a draft report and reloads", async () => {
    as("compliance_officer");
    vi.mocked(complianceApi.submitReport).mockResolvedValue({});
    renderWithRouter(<Compliance />);
    await openReports();
    await userEvent.click(
      await screen.findByRole("button", { name: "Submit" }),
    );
    expect(complianceApi.submitReport).toHaveBeenCalledWith(5);
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        "Report submitted for approval.",
      ),
    );
    await waitFor(() =>
      expect(complianceApi.myStatus).toHaveBeenCalledTimes(2),
    );
  });

  it("reports submit failures", async () => {
    as("admin");
    vi.mocked(complianceApi.submitReport).mockRejectedValue(
      new Error("Locked"),
    );
    renderWithRouter(<Compliance />);
    await openReports();
    await userEvent.click(
      await screen.findByRole("button", { name: "Submit" }),
    );
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Locked"));
  });

  it("lets admins approve reports pending review", async () => {
    as("admin");
    vi.mocked(complianceApi.reports).mockResolvedValue({
      reports: [report({ status: "pending_review" })],
    } as never);
    vi.mocked(complianceApi.approveReport).mockResolvedValue({});
    renderWithRouter(<Compliance />);
    await openReports();
    await userEvent.click(
      await screen.findByRole("button", { name: "Approve" }),
    );
    expect(complianceApi.approveReport).toHaveBeenCalledWith(5);
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Report approved."),
    );
  });

  it("does not let non-admin staff approve reports", async () => {
    as("compliance_officer");
    vi.mocked(complianceApi.reports).mockResolvedValue({
      reports: [report({ status: "pending_review" })],
    } as never);
    renderWithRouter(<Compliance />);
    await openReports();
    await screen.findByText("Q3 Emissions");
    expect(
      screen.queryByRole("button", { name: "Approve" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Submit" }),
    ).not.toBeInTheDocument();
  });

  it("reports approval failures", async () => {
    as("admin");
    vi.mocked(complianceApi.reports).mockResolvedValue({
      reports: [report({ status: "pending_review" })],
    } as never);
    vi.mocked(complianceApi.approveReport).mockRejectedValue(
      new Error("Conflict"),
    );
    renderWithRouter(<Compliance />);
    await openReports();
    await userEvent.click(
      await screen.findByRole("button", { name: "Approve" }),
    );
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Conflict"));
  });
});
