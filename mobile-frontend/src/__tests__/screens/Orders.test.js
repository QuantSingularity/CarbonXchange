import React from "react";
import { Alert } from "react-native";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native";
import OrdersScreen from "../../screens/Main/OrdersScreen";
import { tradingApi } from "../../services/api";

jest.mock("../../services/api", () => ({
  ...jest.requireActual("../../services/api"),
  tradingApi: { listOrders: jest.fn(), cancelOrder: jest.fn() },
}));

const order = (overrides = {}) => ({
  id: 1,
  order_id: "ORD-1",
  credit_type: "reforestation",
  side: "buy",
  status: "open",
  quantity: 100,
  filled_quantity: 25,
  price: 12.5,
  created_at: "2024-03-15T12:00:00Z",
  ...overrides,
});

let alertSpy;
beforeEach(() => {
  jest.clearAllMocks();
  alertSpy = jest.spyOn(Alert, "alert").mockImplementation(() => {});
});
afterEach(() => alertSpy.mockRestore());

const pressAlertButton = async (label) => {
  const buttons = alertSpy.mock.calls[alertSpy.mock.calls.length - 1][2];
  const btn = buttons.find((b) => b.text === label);
  await act(async () => {
    await btn.onPress?.();
  });
};

describe("OrdersScreen", () => {
  it("shows a spinner, then the orders", async () => {
    tradingApi.listOrders.mockResolvedValue({ orders: [order()] });
    render(<OrdersScreen />);
    expect(screen.getByText("Loading orders…")).toBeTruthy();
    expect(await screen.findByText("reforestation")).toBeTruthy();
    expect(tradingApi.listOrders).toHaveBeenCalledWith({ per_page: 30 });
    expect(screen.getByText("ORD-1")).toBeTruthy();
    expect(screen.getByText("BUY")).toBeTruthy();
    expect(screen.getByText("25 / 100 filled")).toBeTruthy();
    expect(screen.getByText("$12.50")).toBeTruthy();
    expect(screen.getByText("Open")).toBeTruthy();
  });

  it("labels orders without a price as Market", async () => {
    tradingApi.listOrders.mockResolvedValue({
      orders: [order({ price: null, side: "sell" })],
    });
    render(<OrdersScreen />);
    expect(await screen.findByText("Market")).toBeTruthy();
    expect(screen.getByText("SELL")).toBeTruthy();
  });

  it("shows the empty state", async () => {
    tradingApi.listOrders.mockResolvedValue({ orders: [] });
    render(<OrdersScreen />);
    expect(await screen.findByText("No orders yet")).toBeTruthy();
  });

  it("tolerates a response without an orders array", async () => {
    tradingApi.listOrders.mockResolvedValue({});
    render(<OrdersScreen />);
    expect(await screen.findByText("No orders yet")).toBeTruthy();
  });

  it("shows an error with retry, and recovers", async () => {
    tradingApi.listOrders.mockRejectedValueOnce(new Error("Server down"));
    tradingApi.listOrders.mockResolvedValueOnce({ orders: [order()] });
    render(<OrdersScreen />);
    expect(await screen.findByText("Server down")).toBeTruthy();

    fireEvent.press(screen.getByText("Try again"));
    expect(await screen.findByText("reforestation")).toBeTruthy();
  });

  describe("cancelling", () => {
    it.each([
      ["open", true],
      ["partially_filled", true],
      ["pending", false],
      ["filled", false],
      ["cancelled", false],
      ["rejected", false],
    ])("status %s -> cancel button visible: %s", async (status, visible) => {
      tradingApi.listOrders.mockResolvedValue({ orders: [order({ status })] });
      render(<OrdersScreen />);
      await screen.findByText("reforestation");
      expect(!!screen.queryByText("Cancel order")).toBe(visible);
    });

    it("asks for confirmation before cancelling", async () => {
      tradingApi.listOrders.mockResolvedValue({ orders: [order()] });
      render(<OrdersScreen />);
      fireEvent.press(await screen.findByText("Cancel order"));
      expect(alertSpy).toHaveBeenCalledWith(
        "Cancel order",
        "Cancel order ORD-1?",
        expect.any(Array),
      );
      expect(tradingApi.cancelOrder).not.toHaveBeenCalled();
    });

    it("cancels and reloads after confirmation", async () => {
      tradingApi.listOrders.mockResolvedValue({ orders: [order()] });
      tradingApi.cancelOrder.mockResolvedValue({});
      render(<OrdersScreen />);
      fireEvent.press(await screen.findByText("Cancel order"));

      await pressAlertButton("Cancel order");

      expect(tradingApi.cancelOrder).toHaveBeenCalledWith("ORD-1");
      await waitFor(() =>
        expect(tradingApi.listOrders).toHaveBeenCalledTimes(2),
      );
    });

    it("keeps the order when the user backs out", async () => {
      tradingApi.listOrders.mockResolvedValue({ orders: [order()] });
      render(<OrdersScreen />);
      fireEvent.press(await screen.findByText("Cancel order"));
      await pressAlertButton("Keep order");
      expect(tradingApi.cancelOrder).not.toHaveBeenCalled();
    });

    it("reports a failed cancellation", async () => {
      tradingApi.listOrders.mockResolvedValue({ orders: [order()] });
      tradingApi.cancelOrder.mockRejectedValue(new Error("Already filled"));
      render(<OrdersScreen />);
      fireEvent.press(await screen.findByText("Cancel order"));

      await pressAlertButton("Cancel order");

      expect(alertSpy).toHaveBeenLastCalledWith(
        "Couldn't cancel",
        "Already filled",
      );
    });
  });
});
