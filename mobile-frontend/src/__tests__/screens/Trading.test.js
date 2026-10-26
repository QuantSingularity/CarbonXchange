import React from "react";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native";
import TradingScreen from "../../screens/Main/TradingScreen";
import { forecastApi, marketApi, tradingApi } from "../../services/api";

let mockRouteParams;
jest.mock("@react-navigation/native", () => ({
  ...jest.requireActual("@react-navigation/native"),
  useRoute: () => ({ params: mockRouteParams }),
}));

jest.mock("../../services/api", () => ({
  ...jest.requireActual("../../services/api"),
  marketApi: { ticker: jest.fn(), depth: jest.fn(), recentTrades: jest.fn() },
  tradingApi: { createOrder: jest.fn() },
  forecastApi: { price: jest.fn() },
}));

const ticker = {
  value: 14.25,
  currency: "USD",
  high_24h: 15,
  low_24h: 13.5,
};
const depth = {
  bids: [{ price: 14, quantity: 100 }],
  asks: [{ price: 14.5, quantity: 50 }],
};

beforeEach(() => {
  jest.clearAllMocks();
  mockRouteParams = undefined;
  marketApi.ticker.mockResolvedValue(ticker);
  marketApi.depth.mockResolvedValue(depth);
  marketApi.recentTrades.mockResolvedValue({
    trades: [{ id: 1, price: 14.1, quantity: 25 }],
  });
  forecastApi.price.mockRejectedValue({ code: "model_unavailable" });
});

const lookUp = async (symbol) => {
  fireEvent.changeText(
    screen.getByPlaceholderText(/e\.g\. reforestation/),
    symbol,
  );
  fireEvent.press(screen.getByText("Look up"));
};

describe("TradingScreen market lookup", () => {
  it("prompts for a symbol before any data is requested", () => {
    render(<TradingScreen />);
    expect(
      screen.getByText(
        "Search a credit type above to see live pricing and depth.",
      ),
    ).toBeTruthy();
    expect(marketApi.ticker).not.toHaveBeenCalled();
  });

  it("loads ticker, depth and recent trades for the searched symbol", async () => {
    render(<TradingScreen />);
    await lookUp("  reforestation ");

    expect(await screen.findByText("$14.25")).toBeTruthy();
    expect(marketApi.ticker).toHaveBeenCalledWith("reforestation");
    expect(marketApi.depth).toHaveBeenCalledWith("reforestation", 6);
    expect(marketApi.recentTrades).toHaveBeenCalledWith({
      credit_type: "reforestation",
      limit: 8,
    });
    expect(screen.getByText(/24h high\s+\$15\.00/)).toBeTruthy();
    expect(screen.getByText(/24h low\s+\$13\.50/)).toBeTruthy();
    expect(screen.getByText("$14.50")).toBeTruthy();
    expect(screen.getByText("$14.00")).toBeTruthy();
    expect(screen.getByText("$14.10")).toBeTruthy();
  });

  it("pre-fills and looks up the credit type passed from navigation", async () => {
    mockRouteParams = { creditType: "blue_carbon" };
    render(<TradingScreen />);
    await waitFor(() =>
      expect(marketApi.ticker).toHaveBeenCalledWith("blue_carbon"),
    );
    expect(screen.getByDisplayValue("blue_carbon")).toBeTruthy();
    expect(screen.getByText("Buy blue_carbon")).toBeTruthy();
  });

  it("shows empty states when the book and tape are empty", async () => {
    marketApi.depth.mockResolvedValue({ bids: [], asks: [] });
    marketApi.recentTrades.mockResolvedValue({ trades: [] });
    render(<TradingScreen />);
    await lookUp("x");
    expect(await screen.findByText("No open orders.")).toBeTruthy();
    expect(screen.getByText("No recent prints.")).toBeTruthy();
  });

  it("degrades gracefully when market calls fail", async () => {
    marketApi.ticker.mockRejectedValue(new Error("404"));
    marketApi.depth.mockRejectedValue(new Error("404"));
    marketApi.recentTrades.mockRejectedValue(new Error("404"));
    render(<TradingScreen />);
    await lookUp("x");
    expect(await screen.findByText("No data yet")).toBeTruthy();
    expect(screen.getByText("No open orders.")).toBeTruthy();
    expect(screen.getByText("No recent prints.")).toBeTruthy();
  });

  it("polls for fresh market data every 15 seconds and stops on unmount", async () => {
    jest.useFakeTimers();
    try {
      const { unmount } = render(<TradingScreen />);
      await lookUp("x");
      await act(async () => {});
      expect(marketApi.ticker).toHaveBeenCalledTimes(1);

      await act(async () => {
        jest.advanceTimersByTime(15000);
      });
      expect(marketApi.ticker).toHaveBeenCalledTimes(2);

      unmount();
      await act(async () => {
        jest.advanceTimersByTime(30000);
      });
      expect(marketApi.ticker).toHaveBeenCalledTimes(2);
    } finally {
      jest.useRealTimers();
    }
  });
});

describe("TradingScreen order entry", () => {
  const quantityInput = () => screen.getByPlaceholderText("100");

  it("requires a symbol", async () => {
    render(<TradingScreen />);
    fireEvent.changeText(quantityInput(), "10");
    fireEvent.press(screen.getByText("Buy credits"));
    expect(
      await screen.findByText("Look up a credit type above first."),
    ).toBeTruthy();
    expect(tradingApi.createOrder).not.toHaveBeenCalled();
  });

  it.each(["", "0", "-5", "abc"])("rejects quantity %p", async (qty) => {
    render(<TradingScreen />);
    await lookUp("x");
    await screen.findByText("$14.25");
    fireEvent.changeText(quantityInput(), qty);
    fireEvent.press(screen.getByText("Buy x"));
    expect(
      await screen.findByText("Enter a quantity greater than zero."),
    ).toBeTruthy();
    expect(tradingApi.createOrder).not.toHaveBeenCalled();
  });

  it("hides the price field for market orders and shows it otherwise", async () => {
    render(<TradingScreen />);
    expect(screen.queryByText("Limit price (USD)")).toBeNull();
    fireEvent.press(screen.getByText("Limit"));
    expect(screen.getByText("Limit price (USD)")).toBeTruthy();
    fireEvent.press(screen.getByText("Market"));
    expect(screen.queryByText("Limit price (USD)")).toBeNull();
  });

  it("requires a positive price for limit orders", async () => {
    render(<TradingScreen />);
    await lookUp("x");
    await screen.findByText("$14.25");
    fireEvent.press(screen.getByText("Limit"));
    fireEvent.changeText(quantityInput(), "10");
    fireEvent.press(screen.getByText("Buy x"));
    expect(
      await screen.findByText("Enter a limit price for non-market orders."),
    ).toBeTruthy();

    fireEvent.changeText(screen.getByPlaceholderText("12.50"), "0");
    fireEvent.press(screen.getByText("Buy x"));
    expect(
      screen.getByText("Enter a limit price for non-market orders."),
    ).toBeTruthy();
    expect(tradingApi.createOrder).not.toHaveBeenCalled();
  });

  it("places a market buy without a price and resets the form", async () => {
    tradingApi.createOrder.mockResolvedValue({ order: { order_id: "ORD-9" } });
    render(<TradingScreen />);
    await lookUp("  x ");
    await screen.findByText("$14.25");

    fireEvent.changeText(quantityInput(), "25");
    fireEvent.press(screen.getByText("Buy x"));

    expect(await screen.findByText("Order ORD-9 placed.")).toBeTruthy();
    expect(tradingApi.createOrder).toHaveBeenCalledWith({
      order_type: "market",
      side: "buy",
      quantity: 25,
      credit_type: "x",
      price: undefined,
    });
    expect(quantityInput().props.value).toBe("");
  });

  it("places a limit sell with the entered price", async () => {
    tradingApi.createOrder.mockResolvedValue({ order: { order_id: "ORD-10" } });
    render(<TradingScreen />);
    await lookUp("x");
    await screen.findByText("$14.25");

    fireEvent.press(screen.getByText("SELL"));
    expect(screen.getByText("Sell x")).toBeTruthy();
    fireEvent.press(screen.getByText("Limit"));
    fireEvent.changeText(quantityInput(), "5");
    fireEvent.changeText(screen.getByPlaceholderText("12.50"), "15.75");
    fireEvent.press(screen.getByText("Sell x"));

    await waitFor(() =>
      expect(tradingApi.createOrder).toHaveBeenCalledWith({
        order_type: "limit",
        side: "sell",
        quantity: 5,
        credit_type: "x",
        price: 15.75,
      }),
    );
    expect(await screen.findByText("Order ORD-10 placed.")).toBeTruthy();
  });

  it("refreshes market data after a successful order", async () => {
    tradingApi.createOrder.mockResolvedValue({ order: { order_id: "ORD-1" } });
    render(<TradingScreen />);
    await lookUp("x");
    await screen.findByText("$14.25");
    const before = marketApi.ticker.mock.calls.length;

    fireEvent.changeText(quantityInput(), "1");
    fireEvent.press(screen.getByText("Buy x"));
    await screen.findByText("Order ORD-1 placed.");
    await waitFor(() =>
      expect(marketApi.ticker.mock.calls.length).toBeGreaterThan(before),
    );
  });

  it("shows the server error when the order is rejected and keeps the inputs", async () => {
    tradingApi.createOrder.mockRejectedValue(new Error("Insufficient credits"));
    render(<TradingScreen />);
    await lookUp("x");
    await screen.findByText("$14.25");

    fireEvent.changeText(quantityInput(), "999");
    fireEvent.press(screen.getByText("Buy x"));

    expect(await screen.findByText("Insufficient credits")).toBeTruthy();
    expect(quantityInput().props.value).toBe("999");
  });
});
