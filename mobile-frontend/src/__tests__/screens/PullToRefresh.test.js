import React from "react";
import { RefreshControl } from "react-native";
import { act, render, screen, waitFor } from "@testing-library/react-native";
import OrdersScreen from "../../screens/Main/OrdersScreen";
import TradeHistoryScreen from "../../screens/Main/TradeHistoryScreen";
import MarketplaceScreen from "../../screens/Main/MarketplaceScreen";
import PortfolioScreen from "../../screens/Main/PortfolioScreen";
import AdminScreen from "../../screens/Main/AdminScreen";
import DashboardScreen from "../../screens/Main/DashboardScreen";
import {
  renderWithStore,
  sampleUser,
} from "../../testUtils/renderWithProviders";
import {
  adminApi,
  complianceApi,
  marketApi,
  projectsApi,
  tradingApi,
} from "../../services/api";

jest.mock("@react-navigation/native", () => ({
  ...jest.requireActual("@react-navigation/native"),
  useNavigation: () => ({ navigate: jest.fn() }),
  useFocusEffect: (cb) => {
    const mockReact = require("react");
    mockReact.useEffect(cb, [cb]);
  },
}));

jest.mock("../../services/api", () => ({
  ...jest.requireActual("../../services/api"),
  tradingApi: {
    listOrders: jest.fn(),
    listTrades: jest.fn(),
    portfolios: jest.fn(),
    holdings: jest.fn(),
  },
  projectsApi: { list: jest.fn() },
  adminApi: { users: jest.fn(), system: jest.fn() },
  complianceApi: { myStatus: jest.fn(), amlSummary: jest.fn() },
  marketApi: { statistics: jest.fn() },
}));

beforeEach(() => {
  jest.clearAllMocks();
  tradingApi.listOrders.mockResolvedValue({ orders: [] });
  tradingApi.listTrades.mockResolvedValue({ trades: [] });
  tradingApi.portfolios.mockResolvedValue({ portfolios: [] });
  tradingApi.holdings.mockResolvedValue({ holdings: [] });
  projectsApi.list.mockResolvedValue({ projects: [] });
  adminApi.users.mockResolvedValue({ users: [] });
  adminApi.system.mockResolvedValue(null);
  complianceApi.myStatus.mockResolvedValue({ is_kyc_approved: true });
  complianceApi.amlSummary.mockResolvedValue(null);
  marketApi.statistics.mockResolvedValue({});
});

async function pullToRefresh() {
  const control = await waitFor(() => screen.UNSAFE_getByType(RefreshControl));
  expect(control.props.refreshing).toBe(false);
  await act(async () => {
    control.props.onRefresh();
  });
}

describe.each([
  ["OrdersScreen", () => <OrdersScreen />, () => tradingApi.listOrders],
  [
    "TradeHistoryScreen",
    () => <TradeHistoryScreen />,
    () => tradingApi.listTrades,
  ],
  ["MarketplaceScreen", () => <MarketplaceScreen />, () => projectsApi.list],
  ["PortfolioScreen", () => <PortfolioScreen />, () => tradingApi.portfolios],
  ["AdminScreen", () => <AdminScreen />, () => adminApi.users],
])("pull-to-refresh on %s", (_name, element, spy) => {
  it("reloads the data and settles back to not-refreshing", async () => {
    render(element());
    await waitFor(() => expect(spy()).toHaveBeenCalledTimes(1));
    await pullToRefresh();
    await waitFor(() => expect(spy()).toHaveBeenCalledTimes(2));
    await waitFor(() =>
      expect(screen.UNSAFE_getByType(RefreshControl).props.refreshing).toBe(
        false,
      ),
    );
  });
});

describe("pull-to-refresh on DashboardScreen", () => {
  it("reloads all sources", async () => {
    renderWithStore(<DashboardScreen />, { authState: { user: sampleUser } });
    await waitFor(() => expect(tradingApi.portfolios).toHaveBeenCalledTimes(1));
    await pullToRefresh();
    await waitFor(() => expect(tradingApi.portfolios).toHaveBeenCalledTimes(2));
    expect(tradingApi.holdings).toHaveBeenCalledTimes(2);
    expect(marketApi.statistics).toHaveBeenCalledTimes(2);
  });
});
