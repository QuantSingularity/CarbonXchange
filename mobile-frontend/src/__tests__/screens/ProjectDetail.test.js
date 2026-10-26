import React from "react";
import { Alert, Linking } from "react-native";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native";
import ProjectDetailScreen from "../../screens/Main/ProjectDetailScreen";
import { creditsApi, projectsApi } from "../../services/api";

const mockNavigate = jest.fn();
jest.mock("@react-navigation/native", () => ({
  ...jest.requireActual("@react-navigation/native"),
  useNavigation: () => ({ navigate: mockNavigate }),
  useRoute: () => ({ params: { projectId: 7 } }),
}));

jest.mock("../../services/api", () => ({
  ...jest.requireActual("../../services/api"),
  projectsApi: { credits: jest.fn() },
  creditsApi: { retire: jest.fn() },
}));

const project = {
  id: 7,
  name: "Mangrove Restoration",
  description: "Restoring coastal mangroves.",
  project_type: "blue_carbon",
  verification_status: "verified",
  validation_status: "approved",
  country: "Indonesia",
  standard: "VCS",
  available_credits: 3200,
  estimated_credit_price: 21,
  methodology: "VM0033",
  developer_name: "Coastal Co",
  onchain_project_id: 12,
  project_start_date: "2022-01-10T00:00:00Z",
  completion_percentage: 42.6,
};

const credit = (o = {}) => ({
  id: 100,
  serial_number: "VCS-001",
  vintage_year: 2023,
  quantity: 500,
  market_price: 20,
  is_available: true,
  is_tokenized: false,
  blockchain_tx_hash: null,
  ...o,
});

let alertSpy;
beforeEach(() => {
  jest.clearAllMocks();
  alertSpy = jest.spyOn(Alert, "alert").mockImplementation(() => {});
  projectsApi.credits.mockResolvedValue({ project, credits: [credit()] });
});
afterEach(() => alertSpy.mockRestore());

const pressAlertButton = async (label) => {
  const buttons = alertSpy.mock.calls[alertSpy.mock.calls.length - 1][2];
  await act(async () => {
    await buttons.find((b) => b.text === label).onPress?.();
  });
};

describe("ProjectDetailScreen", () => {
  it("loads the project and its credit batches", async () => {
    render(<ProjectDetailScreen />);
    expect(screen.getByText("Loading project…")).toBeTruthy();
    expect(await screen.findByText("Mangrove Restoration")).toBeTruthy();
    expect(projectsApi.credits).toHaveBeenCalledWith(7);
    expect(screen.getByText("Restoring coastal mangroves.")).toBeTruthy();
    expect(screen.getByText("Indonesia")).toBeTruthy();
    expect(screen.getByText("VCS")).toBeTruthy();
    expect(screen.getByText("3,200")).toBeTruthy();
    expect(screen.getByText("VM0033")).toBeTruthy();
    expect(screen.getByText("Coastal Co")).toBeTruthy();
    expect(screen.getByText("12")).toBeTruthy();
    expect(screen.getByText("43%")).toBeTruthy();
    expect(screen.getByText("VCS-001")).toBeTruthy();
    expect(screen.getByText(/Vintage 2023/)).toBeTruthy();
  });

  it("falls back for missing optional fields", async () => {
    projectsApi.credits.mockResolvedValue({
      project: {
        ...project,
        standard: null,
        methodology: null,
        developer_name: null,
        onchain_project_id: null,
        estimated_credit_price: null,
        completion_percentage: undefined,
      },
      credits: [],
    });
    render(<ProjectDetailScreen />);
    expect(await screen.findByText("Unlisted")).toBeTruthy();
    expect(screen.getByText("Not yet registered")).toBeTruthy();
    expect(screen.getByText("0%")).toBeTruthy();
    expect(screen.getByText("No credit batches listed yet")).toBeTruthy();
  });

  it("shows an error, with retry", async () => {
    projectsApi.credits.mockRejectedValueOnce(new Error("Not found"));
    render(<ProjectDetailScreen />);
    expect(await screen.findByText("Not found")).toBeTruthy();
    fireEvent.press(screen.getByText("Try again"));
    expect(await screen.findByText("Mangrove Restoration")).toBeTruthy();
  });

  it("shows 'Project not found' when the API returns no project", async () => {
    projectsApi.credits.mockResolvedValue({ credits: [] });
    render(<ProjectDetailScreen />);
    expect(await screen.findByText("Project not found.")).toBeTruthy();
  });

  it("deep links into the trade tab with the project's credit type", async () => {
    render(<ProjectDetailScreen />);
    fireEvent.press(await screen.findByText("Trade this credit type"));
    expect(mockNavigate).toHaveBeenCalledWith("TradeTab", {
      screen: "TradeHome",
      params: { creditType: "blue_carbon" },
    });
  });

  it("shows on-chain status for each credit", async () => {
    projectsApi.credits.mockResolvedValue({
      project,
      credits: [
        credit({ id: 1, serial_number: "A", is_tokenized: false }),
        credit({
          id: 2,
          serial_number: "B",
          is_tokenized: true,
          blockchain_tx_hash: "0x1234567890abcdef1234567890abcdef12345678",
        }),
      ],
    });
    const openURL = jest.spyOn(Linking, "openURL").mockResolvedValue(true);
    render(<ProjectDetailScreen />);
    await screen.findByText("B");
    expect(screen.getByText("Not yet on-chain")).toBeTruthy();
    expect(screen.getByText("Verified on-chain")).toBeTruthy();
    fireEvent.press(screen.getByRole("link"));
    expect(openURL).toHaveBeenCalledWith(
      "https://polygonscan.com/tx/0x1234567890abcdef1234567890abcdef12345678",
    );
    openURL.mockRestore();
  });

  it("only offers Retire for available credits", async () => {
    projectsApi.credits.mockResolvedValue({
      project,
      credits: [
        credit({ id: 1, is_available: true }),
        credit({ id: 2, serial_number: "X", is_available: false }),
      ],
    });
    render(<ProjectDetailScreen />);
    await screen.findByText("X");
    expect(screen.getAllByText("Retire")).toHaveLength(1);
  });

  describe("retiring a credit", () => {
    it("asks for confirmation first", async () => {
      render(<ProjectDetailScreen />);
      fireEvent.press(await screen.findByText("Retire"));
      expect(alertSpy).toHaveBeenCalledWith(
        "Retire credit",
        expect.stringContaining("permanently"),
        expect.any(Array),
      );
      expect(creditsApi.retire).not.toHaveBeenCalled();
    });

    it("retires, confirms and reloads", async () => {
      creditsApi.retire.mockResolvedValue({});
      render(<ProjectDetailScreen />);
      fireEvent.press(await screen.findByText("Retire"));

      await pressAlertButton("Retire");

      expect(creditsApi.retire).toHaveBeenCalledWith(100);
      expect(alertSpy).toHaveBeenCalledWith(
        "Retired",
        "The credit was retired permanently.",
      );
      await waitFor(() => expect(projectsApi.credits).toHaveBeenCalledTimes(2));
    });

    it("does nothing when cancelled", async () => {
      render(<ProjectDetailScreen />);
      fireEvent.press(await screen.findByText("Retire"));
      await pressAlertButton("Cancel");
      expect(creditsApi.retire).not.toHaveBeenCalled();
    });

    it("reports failures", async () => {
      creditsApi.retire.mockRejectedValue(new Error("Already retired"));
      render(<ProjectDetailScreen />);
      fireEvent.press(await screen.findByText("Retire"));
      await pressAlertButton("Retire");
      expect(alertSpy).toHaveBeenLastCalledWith(
        "Couldn't retire",
        "Already retired",
      );
    });
  });
});
