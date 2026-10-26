import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import Trade from "@/pages/Trade";
import { marketApi, tradingApi } from "@/services/api";
import { renderWithRouter } from "@/test/utils";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/components/ForecastPanel", () => ({
  ForecastPanel: ({ symbol }: { symbol: string }) => (
    <div>forecast:{symbol}</div>
  ),
  default: ({ symbol }: { symbol: string }) => <div>forecast:{symbol}</div>,
}));
vi.mock("@/services/api", async (orig) => ({
  ...(await orig<typeof import("@/services/api")>()),
  marketApi: { ticker: vi.fn(), depth: vi.fn(), recentTrades: vi.fn() },
  tradingApi: { createOrder: vi.fn() },
}));

const ticker = {
  value: 14.25,
  currency: "USD",
  change_percentage_24h: 2.5,
  high_24h: 15,
  low_24h: 13.5,
  volume: 12345,
};
const depth = {
  bids: [{ price: 14, quantity: 100 }],
  asks: [{ price: 14.5, quantity: 50 }],
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(marketApi.ticker).mockResolvedValue(ticker as never);
  vi.mocked(marketApi.depth).mockResolvedValue(depth as never);
  vi.mocked(marketApi.recentTrades).mockResolvedValue({
    trades: [
      { id: 1, price: 14.1, quantity: 25, executed_at: "2024-03-15T12:00:00Z" },
    ],
  } as never);
});

afterEach(() => vi.useRealTimers());

const lookUp = async (symbol: string) => {
  const user = userEvent.setup();
  await user.type(screen.getByPlaceholderText(/e\.g\. reforestation/), symbol);
  await user.click(screen.getByRole("button", { name: "Look up" }));
};

describe("Trade page: market lookup", () => {
  it("prompts for a symbol first", () => {
    renderWithRouter(<Trade />);
    expect(screen.getByText("Search for a credit type")).toBeInTheDocument();
    expect(marketApi.ticker).not.toHaveBeenCalled();
  });

  it("loads ticker, depth and trades for the searched symbol", async () => {
    renderWithRouter(<Trade />);
    await lookUp("  reforestation ");
    expect(await screen.findByText("$14.25")).toBeInTheDocument();
    expect(marketApi.ticker).toHaveBeenCalledWith("reforestation");
    expect(marketApi.depth).toHaveBeenCalledWith("reforestation", 8);
    expect(marketApi.recentTrades).toHaveBeenCalledWith({
      credit_type: "reforestation",
      limit: 10,
    });
    expect(screen.getByText("2.5% (24h)")).toBeInTheDocument();
    expect(screen.getByText("$15.00")).toBeInTheDocument();
    expect(screen.getByText("$13.50")).toBeInTheDocument();
    expect(screen.getByText("12,345")).toBeInTheDocument();
    expect(screen.getByText("forecast:reforestation")).toBeInTheDocument();
  });

  it("styles a falling market as a loss", async () => {
    vi.mocked(marketApi.ticker).mockResolvedValue({
      ...ticker,
      change_percentage_24h: -1.5,
    } as never);
    renderWithRouter(<Trade />);
    await lookUp("x");
    const change = await screen.findByText("-1.5% (24h)");
    expect(change).toHaveClass("text-loss");
  });

  it("reads the initial symbol from ?credit_type=", async () => {
    renderWithRouter(<Trade />, { route: "/trade?credit_type=blue_carbon" });
    await waitFor(() =>
      expect(marketApi.ticker).toHaveBeenCalledWith("blue_carbon"),
    );
    expect(screen.getByDisplayValue("blue_carbon")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Buy blue_carbon" }),
    ).toBeInTheDocument();
  });

  it("explains when there is no market data at all", async () => {
    vi.mocked(marketApi.ticker).mockRejectedValue(new Error("404"));
    vi.mocked(marketApi.depth).mockRejectedValue(new Error("404"));
    vi.mocked(marketApi.recentTrades).mockRejectedValue(new Error("404"));
    renderWithRouter(<Trade />);
    await lookUp("nothing");
    expect(
      await screen.findByText("No market data found for this symbol yet."),
    ).toBeInTheDocument();
  });

  it("still shows partial data when only some calls fail", async () => {
    vi.mocked(marketApi.ticker).mockRejectedValue(new Error("404"));
    renderWithRouter(<Trade />);
    await lookUp("x");
    await waitFor(() => expect(marketApi.depth).toHaveBeenCalled());
    expect(
      screen.queryByText("No market data found for this symbol yet."),
    ).not.toBeInTheDocument();
  });

  it("polls every 15s and stops after unmount", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { unmount } = renderWithRouter(<Trade />, {
      route: "/trade?credit_type=x",
    });
    await waitFor(() => expect(marketApi.ticker).toHaveBeenCalledTimes(1));

    await act(async () => {
      await vi.advanceTimersByTimeAsync(15000);
    });
    expect(marketApi.ticker).toHaveBeenCalledTimes(2);

    unmount();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(45000);
    });
    expect(marketApi.ticker).toHaveBeenCalledTimes(2);
  });
});

describe("Trade page: order entry", () => {
  const qty = () => screen.getByLabelText(/Quantity/);
  const placeOrder = () =>
    fireEvent.submit(qty().closest("form") as HTMLFormElement);

  it("requires a symbol", async () => {
    renderWithRouter(<Trade />);
    fireEvent.change(qty(), { target: { value: "10" } });
    placeOrder();
    expect(
      await screen.findByText(/Enter a credit type \/ symbol above/),
    ).toBeInTheDocument();
    expect(tradingApi.createOrder).not.toHaveBeenCalled();
  });

  it.each(["", "0", "-3", "abc"])("rejects quantity %j", async (value) => {
    renderWithRouter(<Trade />, { route: "/trade?credit_type=x" });
    fireEvent.change(qty(), { target: { value } });
    placeOrder();
    expect(
      await screen.findByText("Enter a quantity greater than zero."),
    ).toBeInTheDocument();
    expect(tradingApi.createOrder).not.toHaveBeenCalled();
  });

  it("shows the limit price field only for non-market orders", async () => {
    renderWithRouter(<Trade />, { route: "/trade?credit_type=x" });
    expect(screen.queryByLabelText(/Limit price/)).not.toBeInTheDocument();
    await userEvent.click(screen.getAllByRole("combobox")[0]);
    await userEvent.click(await screen.findByRole("option", { name: "Limit" }));
    expect(screen.getByLabelText(/Limit price/)).toBeInTheDocument();
  });

  it("requires a positive limit price for limit orders", async () => {
    renderWithRouter(<Trade />, { route: "/trade?credit_type=x" });
    await userEvent.click(screen.getAllByRole("combobox")[0]);
    await userEvent.click(await screen.findByRole("option", { name: "Limit" }));
    fireEvent.change(qty(), { target: { value: "5" } });
    placeOrder();
    expect(
      await screen.findByText("Enter a limit price for non-market orders."),
    ).toBeInTheDocument();
    expect(tradingApi.createOrder).not.toHaveBeenCalled();
  });

  it("places a market buy and resets the quantity", async () => {
    vi.mocked(tradingApi.createOrder).mockResolvedValue({
      order: { order_id: "ORD-9" },
    } as never);
    renderWithRouter(<Trade />, { route: "/trade?credit_type=x" });
    await screen.findByText("$14.25");

    fireEvent.change(qty(), { target: { value: "25" } });
    placeOrder();

    await waitFor(() =>
      expect(tradingApi.createOrder).toHaveBeenCalledWith({
        order_type: "market",
        side: "buy",
        quantity: 25,
        credit_type: "x",
        price: undefined,
        vintage_year: undefined,
      }),
    );
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Buy order ORD-9 placed."),
    );
    expect(qty()).toHaveValue(null);
  });

  it("places a limit sell with price and vintage", async () => {
    vi.mocked(tradingApi.createOrder).mockResolvedValue({
      order: { order_id: "ORD-10" },
    } as never);
    renderWithRouter(<Trade />, { route: "/trade?credit_type=x" });
    await screen.findByText("$14.25");

    await userEvent.click(screen.getByRole("button", { name: "sell" }));
    await userEvent.click(screen.getAllByRole("combobox")[0]);
    await userEvent.click(await screen.findByRole("option", { name: "Limit" }));
    fireEvent.change(qty(), { target: { value: "5" } });
    fireEvent.change(screen.getByLabelText(/Limit price/), {
      target: { value: "15.75" },
    });
    fireEvent.change(screen.getByLabelText(/Vintage/), {
      target: { value: "2023" },
    });
    placeOrder();

    await waitFor(() =>
      expect(tradingApi.createOrder).toHaveBeenCalledWith({
        order_type: "limit",
        side: "sell",
        quantity: 5,
        credit_type: "x",
        price: 15.75,
        vintage_year: 2023,
      }),
    );
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Sell order ORD-10 placed."),
    );
  });

  it("shows the server error and keeps the entered quantity", async () => {
    vi.mocked(tradingApi.createOrder).mockRejectedValue(
      new Error("Insufficient credits"),
    );
    renderWithRouter(<Trade />, { route: "/trade?credit_type=x" });
    await screen.findByText("$14.25");
    fireEvent.change(qty(), { target: { value: "999" } });
    placeOrder();
    expect(await screen.findByText("Insufficient credits")).toBeInTheDocument();
    expect(qty()).toHaveValue(999);
  });
});
