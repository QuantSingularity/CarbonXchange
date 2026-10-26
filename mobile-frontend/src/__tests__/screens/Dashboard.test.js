import React from "react";
import { fireEvent, screen } from "@testing-library/react-native";
import DashboardScreen from "../../screens/Main/DashboardScreen";
import {
  renderWithStore,
  sampleUser,
} from "../../testUtils/renderWithProviders";
import { complianceApi, marketApi, tradingApi } from "../../services/api";

const mockNavigate = jest.fn();
jest.mock("@react-navigation/native", () => ({
  ...jest.requireActual("@react-navigation/native"),
  useNavigation: () => ({ navigate: mockNavigate }),
  useFocusEffect: (cb) => {
    const mockReact = require("react");
    mockReact.useEffect(cb, [cb]);
  },
}));

jest.mock("../../services/api", () => ({
  ...jest.requireActual("../../services/api"),
  tradingApi: {
    portfolios: jest.fn(),
    holdings: jest.fn(),
    listOrders: jest.fn(),
  },
  complianceApi: { myStatus: jest.fn() },
  marketApi: { statistics: jest.fn() },
}));

const orders = [
  { id: 1, credit_type: "reforestation", quantity: 100, status: "open" },
  { id: 2, credit_type: "blue_carbon", quantity: 2500, status: "filled" },
];
const holdings = [
  { id: 1, quantity: 60, average_cost: 10, total_pnl: 100 },
  { id: 2, quantity: 40, average_cost: 12.5, total_pnl: -30 },
];

const render = () =>
  renderWithStore(<DashboardScreen />, { authState: { user: sampleUser } });

beforeEach(() => {
  jest.clearAllMocks();
  tradingApi.portfolios.mockResolvedValue({
    portfolios: [
      { total_value: 1000, total_pnl: 70, total_credits: 100 },
      { total_value: 250, total_pnl: 0, total_credits: 0 },
    ],
  });
  tradingApi.holdings.mockResolvedValue({ holdings });
  tradingApi.listOrders.mockResolvedValue({ orders });
  complianceApi.myStatus.mockResolvedValue({ is_kyc_approved: true });
  marketApi.statistics.mockResolvedValue({
    average_price: 16.4,
    trade_count: 1200,
  });
});

describe("DashboardScreen", () => {
  it("greets the user and shows loading first", async () => {
    render();
    expect(screen.getByText("Loading your dashboard…")).toBeTruthy();
    expect(await screen.findByText("Welcome back, Ada")).toBeTruthy();
  });

  it("requests all five data sources", async () => {
    render();
    await screen.findByText("Welcome back, Ada");
    expect(tradingApi.portfolios).toHaveBeenCalled();
    expect(tradingApi.holdings).toHaveBeenCalled();
    expect(tradingApi.listOrders).toHaveBeenCalledWith({ per_page: 5 });
    expect(complianceApi.myStatus).toHaveBeenCalled();
    expect(marketApi.statistics).toHaveBeenCalledWith({ days: 7 });
  });

  it("summarises portfolio value, P&L, credits and market stats", async () => {
    render();
    expect(await screen.findByText("$1,250.00")).toBeTruthy();
    expect(screen.getByText("+$70.00 all-time")).toBeTruthy();
    expect(screen.getByText("100")).toBeTruthy();
    expect(screen.getByText("$16.40")).toBeTruthy();
    expect(screen.getByText("1,200 trades")).toBeTruthy();
    expect(screen.getByText("Verified")).toBeTruthy();
  });

  it("shows negative P&L without a plus sign", async () => {
    tradingApi.portfolios.mockResolvedValue({
      portfolios: [{ total_value: 100, total_pnl: -25, total_credits: 5 }],
    });
    render();
    expect(await screen.findByText("-$25.00 all-time")).toBeTruthy();
  });

  it("lists recent orders and top holdings", async () => {
    render();
    expect(await screen.findByText("reforestation")).toBeTruthy();
    expect(screen.getByText("2,500 credits")).toBeTruthy();
    expect(screen.getByText("Filled")).toBeTruthy();
    expect(screen.getByText("Avg. cost $12.50")).toBeTruthy();
    expect(screen.getByText("+$100.00")).toBeTruthy();
    expect(screen.getByText("-$30.00")).toBeTruthy();
  });

  it("limits top holdings to five", async () => {
    tradingApi.holdings.mockResolvedValue({
      holdings: Array.from({ length: 8 }, (_, i) => ({
        id: i + 1,
        quantity: i + 1,
        average_cost: 1,
        total_pnl: 1,
      })),
    });
    render();
    await screen.findByText("Top holdings");
    expect(screen.getAllByText(/Avg\. cost/)).toHaveLength(5);
  });

  it("shows empty states and an order shortcut for new users", async () => {
    tradingApi.holdings.mockResolvedValue({ holdings: [] });
    tradingApi.listOrders.mockResolvedValue({ orders: [] });
    render();
    expect(await screen.findByText("No orders yet")).toBeTruthy();
    expect(screen.getByText("No holdings yet")).toBeTruthy();
    fireEvent.press(screen.getByText("Place an order"));
    expect(mockNavigate).toHaveBeenCalledWith("TradeTab");
  });

  it("nudges unverified users to finish KYC", async () => {
    complianceApi.myStatus.mockResolvedValue({ is_kyc_approved: false });
    render();
    fireEvent.press(await screen.findByText("Identity verification pending"));
    expect(mockNavigate).toHaveBeenCalledWith("MoreTab", { screen: "Profile" });
    expect(screen.getByText("Pending")).toBeTruthy();
  });

  it("does not show the KYC nudge to verified users", async () => {
    render();
    await screen.findByText("Welcome back, Ada");
    expect(screen.queryByText("Identity verification pending")).toBeNull();
  });

  it("links 'View all' to the order history", async () => {
    render();
    fireEvent.press(await screen.findByText("View all"));
    expect(mockNavigate).toHaveBeenCalledWith("MoreTab", { screen: "Orders" });
  });

  it("ignores failing sources and renders what it has", async () => {
    tradingApi.portfolios.mockRejectedValue(new Error("x"));
    tradingApi.holdings.mockRejectedValue(new Error("x"));
    tradingApi.listOrders.mockRejectedValue(new Error("x"));
    complianceApi.myStatus.mockRejectedValue(new Error("x"));
    marketApi.statistics.mockRejectedValue(new Error("x"));
    render();
    expect(await screen.findByText("Welcome back, Ada")).toBeTruthy();
    expect(screen.getByText("$0.00")).toBeTruthy();
    expect(screen.getByText("No data yet")).toBeTruthy();
    expect(screen.getByText("Pending")).toBeTruthy();
  });

  it("treats a market-statistics error payload as 'no data'", async () => {
    marketApi.statistics.mockResolvedValue({ error: "no trades" });
    render();
    expect(await screen.findByText("No data yet")).toBeTruthy();
  });
});
