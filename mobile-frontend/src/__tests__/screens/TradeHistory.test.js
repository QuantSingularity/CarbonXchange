import React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import TradeHistoryScreen from "../../screens/Main/TradeHistoryScreen";
import { tradingApi } from "../../services/api";

jest.mock("../../services/api", () => ({
  ...jest.requireActual("../../services/api"),
  tradingApi: { listTrades: jest.fn() },
}));

const trade = (overrides = {}) => ({
  id: 1,
  trade_id: "TRD-1",
  credit_type: "blue_carbon",
  status: "settled",
  quantity: 40,
  price: 15,
  total_value: 600,
  currency: "USD",
  executed_at: "2024-03-15T12:00:00Z",
  ...overrides,
});

beforeEach(() => jest.clearAllMocks());

describe("TradeHistoryScreen", () => {
  it("lists settled trades with price and total", async () => {
    tradingApi.listTrades.mockResolvedValue({ trades: [trade()] });
    render(<TradeHistoryScreen />);
    expect(screen.getByText("Loading transactions…")).toBeTruthy();

    expect(await screen.findByText("blue_carbon")).toBeTruthy();
    expect(tradingApi.listTrades).toHaveBeenCalledWith({ per_page: 30 });
    expect(screen.getByText("TRD-1")).toBeTruthy();
    expect(screen.getByText(/40 @\s+\$15\.00/)).toBeTruthy();
    expect(screen.getByText("$600.00")).toBeTruthy();
    expect(screen.getByText("Settled")).toBeTruthy();
  });

  it("falls back to a dash when the credit type is missing", async () => {
    tradingApi.listTrades.mockResolvedValue({
      trades: [trade({ credit_type: undefined })],
    });
    render(<TradeHistoryScreen />);
    expect(await screen.findByText("-")).toBeTruthy();
  });

  it("shows the empty state", async () => {
    tradingApi.listTrades.mockResolvedValue({ trades: [] });
    render(<TradeHistoryScreen />);
    expect(await screen.findByText("No transactions yet")).toBeTruthy();
  });

  it("shows an error and retries", async () => {
    tradingApi.listTrades.mockRejectedValueOnce(new Error("Timeout"));
    tradingApi.listTrades.mockResolvedValueOnce({ trades: [trade()] });
    render(<TradeHistoryScreen />);
    expect(await screen.findByText("Timeout")).toBeTruthy();
    fireEvent.press(screen.getByText("Try again"));
    expect(await screen.findByText("TRD-1")).toBeTruthy();
  });
});
