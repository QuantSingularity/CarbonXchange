import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import Orders from "@/pages/Orders";
import { tradingApi } from "@/services/api";
import { renderWithRouter } from "@/test/utils";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/services/api", async (orig) => ({
  ...(await orig<typeof import("@/services/api")>()),
  tradingApi: { listOrders: vi.fn(), cancelOrder: vi.fn() },
}));

const order = (o: Record<string, unknown> = {}) => ({
  id: 1,
  order_id: "ORD-1",
  order_type: "stop_limit",
  side: "buy",
  status: "open",
  credit_type: "reforestation",
  quantity: 100,
  filled_quantity: 25,
  price: 12.5,
  created_at: "2024-03-15T12:00:00Z",
  ...o,
});

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(tradingApi.listOrders).mockResolvedValue({
    orders: [order()],
    pages: 1,
    total: 1,
    current_page: 1,
  } as never);
});

describe("Orders page", () => {
  it("loads and renders orders", async () => {
    renderWithRouter(<Orders />);
    expect(await screen.findByText("ORD-1")).toBeInTheDocument();
    expect(tradingApi.listOrders).toHaveBeenCalledWith({
      page: 1,
      per_page: 15,
      status: undefined,
    });
    expect(screen.getByText("reforestation")).toBeInTheDocument();
    expect(screen.getByText("stop limit")).toBeInTheDocument();
    expect(screen.getByText("25 / 100")).toBeInTheDocument();
    expect(screen.getByText("$12.50")).toBeInTheDocument();
    expect(screen.getByText("Open")).toBeInTheDocument();
  });

  it("labels priceless orders as Market", async () => {
    vi.mocked(tradingApi.listOrders).mockResolvedValue({
      orders: [order({ price: null })],
      pages: 1,
    } as never);
    renderWithRouter(<Orders />);
    expect(await screen.findByText("Market")).toBeInTheDocument();
  });

  it("shows an empty state", async () => {
    vi.mocked(tradingApi.listOrders).mockResolvedValue({
      orders: [],
      pages: 1,
    } as never);
    renderWithRouter(<Orders />);
    expect(await screen.findByText("No orders yet")).toBeInTheDocument();
  });

  it("shows an error and retries", async () => {
    vi.mocked(tradingApi.listOrders).mockRejectedValueOnce(
      new Error("Server down"),
    );
    renderWithRouter(<Orders />);
    expect(await screen.findByText("Server down")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("ORD-1")).toBeInTheDocument();
  });

  it.each([
    ["open", true],
    ["partially_filled", true],
    ["pending", false],
    ["filled", false],
    ["cancelled", false],
    ["rejected", false],
  ])("status %s shows Cancel: %s", async (status, visible) => {
    vi.mocked(tradingApi.listOrders).mockResolvedValue({
      orders: [order({ status })],
      pages: 1,
    } as never);
    renderWithRouter(<Orders />);
    await screen.findByText("ORD-1");
    expect(!!screen.queryByRole("button", { name: /cancel/i })).toBe(visible);
  });

  it("cancels an order, notifies and reloads", async () => {
    vi.mocked(tradingApi.cancelOrder).mockResolvedValue({} as never);
    renderWithRouter(<Orders />);
    await userEvent.click(
      await screen.findByRole("button", { name: /cancel/i }),
    );
    expect(tradingApi.cancelOrder).toHaveBeenCalledWith("ORD-1");
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Order cancelled."),
    );
    await waitFor(() => expect(tradingApi.listOrders).toHaveBeenCalledTimes(2));
  });

  it("reports a failed cancellation", async () => {
    vi.mocked(tradingApi.cancelOrder).mockRejectedValue(
      new Error("Already filled"),
    );
    renderWithRouter(<Orders />);
    await userEvent.click(
      await screen.findByRole("button", { name: /cancel/i }),
    );
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Already filled"),
    );
  });

  it("paginates", async () => {
    vi.mocked(tradingApi.listOrders).mockResolvedValue({
      orders: [order()],
      pages: 3,
    } as never);
    renderWithRouter(<Orders />);
    await screen.findByText("ORD-1");
    await userEvent.click(screen.getByRole("button", { name: "2" }));
    await waitFor(() =>
      expect(tradingApi.listOrders).toHaveBeenLastCalledWith({
        page: 2,
        per_page: 15,
        status: undefined,
      }),
    );
  });

  it("hides pagination for a single page", async () => {
    renderWithRouter(<Orders />);
    await screen.findByText("ORD-1");
    expect(screen.queryByRole("button", { name: "1" })).not.toBeInTheDocument();
  });

  it("filters by status and resets to page 1", async () => {
    vi.mocked(tradingApi.listOrders).mockResolvedValue({
      orders: [order()],
      pages: 3,
    } as never);
    renderWithRouter(<Orders />);
    await screen.findByText("ORD-1");
    await userEvent.click(screen.getByRole("button", { name: "3" }));
    await waitFor(() =>
      expect(tradingApi.listOrders).toHaveBeenLastCalledWith(
        expect.objectContaining({ page: 3 }),
      ),
    );

    await userEvent.click(screen.getByRole("combobox"));
    await userEvent.click(
      await screen.findByRole("option", { name: "Filled" }),
    );
    await waitFor(() =>
      expect(tradingApi.listOrders).toHaveBeenLastCalledWith({
        page: 1,
        per_page: 15,
        status: "filled",
      }),
    );
    expect(
      within(screen.getByRole("combobox")).getByText("Filled"),
    ).toBeInTheDocument();
  });
});
