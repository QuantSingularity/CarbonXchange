import React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import PortfolioScreen from "../../screens/Main/PortfolioScreen";
import { tradingApi } from "../../services/api";

const mockNavigate = jest.fn();
jest.mock("@react-navigation/native", () => ({
  ...jest.requireActual("@react-navigation/native"),
  useNavigation: () => ({ navigate: mockNavigate }),
}));

jest.mock("../../services/api", () => ({
  ...jest.requireActual("../../services/api"),
  tradingApi: { portfolios: jest.fn(), holdings: jest.fn() },
}));

const portfolios = [
  { id: 1, total_value: 1000, total_pnl: 150, total_credits: 80 },
  { id: 2, total_value: 500.5, total_pnl: -50.25, total_credits: 20 },
];
const holdings = [
  {
    id: 1,
    vintage_year: 2022,
    quantity: 60,
    average_cost: 10,
    current_value: 700,
    total_pnl: 100,
    currency: "USD",
  },
  {
    id: 2,
    vintage_year: null,
    quantity: 40,
    average_cost: 12,
    current_value: 0,
    total_pnl: -30,
    currency: "USD",
  },
];

beforeEach(() => {
  jest.clearAllMocks();
  tradingApi.portfolios.mockResolvedValue({ portfolios });
  tradingApi.holdings.mockResolvedValue({ holdings });
});

describe("PortfolioScreen", () => {
  it("aggregates totals across portfolios", async () => {
    render(<PortfolioScreen />);
    expect(screen.getByText("Loading your portfolio…")).toBeTruthy();
    expect(await screen.findByText("$1,500.50")).toBeTruthy();
    expect(screen.getByText("+$99.75")).toBeTruthy();
    expect(screen.getByText("100")).toBeTruthy();
    expect(screen.getByText("2")).toBeTruthy();
  });

  it("renders each holding with its P&L sign", async () => {
    render(<PortfolioScreen />);
    expect(await screen.findByText(/Vintage 2022/)).toBeTruthy();
    expect(screen.getByText("+$100.00")).toBeTruthy();
    expect(screen.getByText("-$30.00")).toBeTruthy();
    expect(screen.getByText("Avg. cost $10.00")).toBeTruthy();
  });

  it("charts only holdings with positive value", async () => {
    render(<PortfolioScreen />);
    const chart = await screen.findByTestId("pie-chart");
    expect(JSON.parse(chart.props.accessibilityLabel)).toEqual([
      "Vintage 2022",
    ]);
  });

  it("omits the chart when no holding has value", async () => {
    tradingApi.holdings.mockResolvedValue({
      holdings: [{ ...holdings[0], current_value: 0 }],
    });
    render(<PortfolioScreen />);
    await screen.findByText(/Vintage 2022/);
    expect(screen.queryByTestId("pie-chart")).toBeNull();
  });

  it("shows an empty state with a shortcut to the trade desk", async () => {
    tradingApi.holdings.mockResolvedValue({ holdings: [] });
    render(<PortfolioScreen />);
    expect(await screen.findByText("No holdings yet")).toBeTruthy();
    fireEvent.press(screen.getByText("Go to trade desk"));
    expect(mockNavigate).toHaveBeenCalledWith("TradeTab");
  });

  it("handles empty portfolios gracefully", async () => {
    tradingApi.portfolios.mockResolvedValue({});
    tradingApi.holdings.mockResolvedValue({});
    render(<PortfolioScreen />);
    expect(await screen.findByText("$0.00")).toBeTruthy();
    expect(screen.getByText("+$0.00")).toBeTruthy();
  });

  it("shows an error with retry if either request fails", async () => {
    tradingApi.holdings.mockRejectedValueOnce(new Error("Boom"));
    render(<PortfolioScreen />);
    expect(await screen.findByText("Boom")).toBeTruthy();
    fireEvent.press(screen.getByText("Try again"));
    expect(await screen.findByText("$1,500.50")).toBeTruthy();
  });
});
