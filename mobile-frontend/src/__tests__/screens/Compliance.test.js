import React from "react";
import { fireEvent, screen } from "@testing-library/react-native";
import ComplianceScreen from "../../screens/Main/ComplianceScreen";
import {
  renderWithStore,
  sampleUser,
} from "../../testUtils/renderWithProviders";
import { complianceApi } from "../../services/api";

jest.mock("../../services/api", () => ({
  ...jest.requireActual("../../services/api"),
  complianceApi: { myStatus: jest.fn(), records: jest.fn() },
}));

const approved = {
  is_kyc_approved: true,
  kyc_status: "approved",
  risk_level: "low",
};
const pending = {
  is_kyc_approved: false,
  kyc_status: "under_review",
  risk_level: "medium",
};
const record = (o = {}) => ({
  id: 1,
  framework: "eu_ets",
  status: "open",
  rule_description: "Annual surrender obligation",
  due_date: "2024-12-31T00:00:00Z",
  ...o,
});

const render = (user = sampleUser) =>
  renderWithStore(<ComplianceScreen />, { authState: { user } });

beforeEach(() => {
  jest.clearAllMocks();
  complianceApi.myStatus.mockResolvedValue(approved);
  complianceApi.records.mockResolvedValue({ records: [record()] });
});

describe("ComplianceScreen", () => {
  it("shows a verified identity banner", async () => {
    render();
    expect(screen.getByText("Loading compliance status…")).toBeTruthy();
    expect(await screen.findByText("Identity verified")).toBeTruthy();
    expect(screen.getByText("KYC: Approved · Risk tier: Low")).toBeTruthy();
    expect(screen.getByText("shield-checkmark")).toBeTruthy();
  });

  it("shows a pending banner when KYC is not approved", async () => {
    complianceApi.myStatus.mockResolvedValue(pending);
    render();
    expect(await screen.findByText("Verification pending")).toBeTruthy();
    expect(
      screen.getByText("KYC: Under Review · Risk tier: Medium"),
    ).toBeTruthy();
    expect(screen.getByText("shield-half")).toBeTruthy();
  });

  it("lists compliance records", async () => {
    render();
    expect(await screen.findByText("Eu Ets")).toBeTruthy();
    expect(complianceApi.records).toHaveBeenCalledWith({ per_page: 20 });
    expect(screen.getByText("Annual surrender obligation")).toBeTruthy();
    expect(screen.getByText("Due Dec 31, 2024")).toBeTruthy();
    expect(screen.getByText("Open")).toBeTruthy();
  });

  it("hides the due date when a record has none", async () => {
    complianceApi.records.mockResolvedValue({
      records: [record({ due_date: null })],
    });
    render();
    await screen.findByText("Annual surrender obligation");
    expect(screen.queryByText(/^Due /)).toBeNull();
  });

  it("shows an empty state when nothing is flagged", async () => {
    complianceApi.records.mockResolvedValue({ records: [] });
    render();
    expect(await screen.findByText("No compliance records")).toBeTruthy();
  });

  it.each(["admin", "compliance_officer", "auditor"])(
    "points %s users to the web console",
    async (role) => {
      render({ ...sampleUser, role });
      expect(
        await screen.findByText(/available on the web\s+console/),
      ).toBeTruthy();
    },
  );

  it("does not show the web console note to regular users", async () => {
    render();
    await screen.findByText("Identity verified");
    expect(screen.queryByText(/web\s+console/)).toBeNull();
  });

  it("shows an error with retry", async () => {
    complianceApi.myStatus.mockRejectedValueOnce(new Error("Forbidden"));
    render();
    expect(await screen.findByText("Forbidden")).toBeTruthy();
    fireEvent.press(screen.getByText("Try again"));
    expect(await screen.findByText("Identity verified")).toBeTruthy();
  });
});
