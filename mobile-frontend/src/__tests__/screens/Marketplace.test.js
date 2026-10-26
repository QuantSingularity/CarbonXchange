import React from "react";
import {
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native";
import MarketplaceScreen from "../../screens/Main/MarketplaceScreen";
import { projectsApi } from "../../services/api";

const mockNavigate = jest.fn();
jest.mock("@react-navigation/native", () => ({
  ...jest.requireActual("@react-navigation/native"),
  useNavigation: () => ({ navigate: mockNavigate }),
}));

jest.mock("../../services/api", () => ({
  ...jest.requireActual("../../services/api"),
  projectsApi: { list: jest.fn() },
}));

const projects = [
  {
    id: 1,
    name: "Amazon Reforestation",
    country: "Brazil",
    project_type: "reforestation",
    verification_status: "verified",
    estimated_credit_price: 18.5,
    available_credits: 12000,
  },
  {
    id: 2,
    name: "Gobi Wind Farm",
    country: "Mongolia",
    project_type: "renewable_energy",
    verification_status: "pending",
    estimated_credit_price: null,
    available_credits: 500,
  },
];

beforeEach(() => {
  jest.clearAllMocks();
  projectsApi.list.mockResolvedValue({ projects });
});

describe("MarketplaceScreen", () => {
  it("loads and lists projects", async () => {
    render(<MarketplaceScreen />);
    expect(screen.getByText("Loading projects…")).toBeTruthy();
    expect(await screen.findByText("Amazon Reforestation")).toBeTruthy();
    expect(projectsApi.list).toHaveBeenCalledWith({
      per_page: 30,
      type: undefined,
    });
    expect(screen.getByText("Gobi Wind Farm")).toBeTruthy();
    expect(screen.getByText("$18.50")).toBeTruthy();
    expect(screen.getByText("12,000")).toBeTruthy();
    expect(screen.getByText("Brazil")).toBeTruthy();
    expect(screen.getByText("Verified")).toBeTruthy();
  });

  it("shows a dash when a project has no estimated price", async () => {
    render(<MarketplaceScreen />);
    await screen.findByText("Gobi Wind Farm");
    expect(screen.getAllByText("-").length).toBeGreaterThanOrEqual(1);
  });

  it("filters by search text on name", async () => {
    render(<MarketplaceScreen />);
    await screen.findByText("Amazon Reforestation");
    fireEvent.changeText(
      screen.getByPlaceholderText("Search projects or countries…"),
      "gobi",
    );
    expect(screen.queryByText("Amazon Reforestation")).toBeNull();
    expect(screen.getByText("Gobi Wind Farm")).toBeTruthy();
  });

  it("filters by search text on country, case-insensitively", async () => {
    render(<MarketplaceScreen />);
    await screen.findByText("Amazon Reforestation");
    fireEvent.changeText(
      screen.getByPlaceholderText("Search projects or countries…"),
      "BRAZIL",
    );
    expect(screen.getByText("Amazon Reforestation")).toBeTruthy();
    expect(screen.queryByText("Gobi Wind Farm")).toBeNull();
  });

  it("shows the empty state when nothing matches", async () => {
    render(<MarketplaceScreen />);
    await screen.findByText("Amazon Reforestation");
    fireEvent.changeText(
      screen.getByPlaceholderText("Search projects or countries…"),
      "zzz",
    );
    expect(screen.getByText("No projects found")).toBeTruthy();
  });

  it("requests a specific project type when a chip is selected", async () => {
    render(<MarketplaceScreen />);
    await screen.findByText("Amazon Reforestation");
    fireEvent.press(screen.getByText("Blue Carbon"));
    await waitFor(() =>
      expect(projectsApi.list).toHaveBeenLastCalledWith({
        per_page: 30,
        type: "blue_carbon",
      }),
    );
  });

  it("returns to all types", async () => {
    render(<MarketplaceScreen />);
    await screen.findByText("Amazon Reforestation");
    fireEvent.press(screen.getByText("Soil Carbon"));
    await waitFor(() => expect(projectsApi.list).toHaveBeenCalledTimes(2));
    fireEvent.press(screen.getByText("All types"));
    await waitFor(() =>
      expect(projectsApi.list).toHaveBeenLastCalledWith({
        per_page: 30,
        type: undefined,
      }),
    );
  });

  it("opens the project detail when a card is tapped", async () => {
    render(<MarketplaceScreen />);
    fireEvent.press(await screen.findByText("Gobi Wind Farm"));
    expect(mockNavigate).toHaveBeenCalledWith("ProjectDetail", {
      projectId: 2,
    });
  });

  it("shows an error with retry", async () => {
    projectsApi.list.mockRejectedValueOnce(new Error("Gateway timeout"));
    render(<MarketplaceScreen />);
    expect(await screen.findByText("Gateway timeout")).toBeTruthy();
    fireEvent.press(screen.getByText("Try again"));
    expect(await screen.findByText("Amazon Reforestation")).toBeTruthy();
  });
});
