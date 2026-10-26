import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import Dashboard from "@/pages/Dashboard";
import { useAuth } from "@/contexts/AuthContext";
import { complianceApi, marketApi, tradingApi } from "@/services/api";
import { renderWithRouter, sampleUser } from "@/test/utils";

vi.mock("@/contexts/AuthContext", () => ({ useAuth: vi.fn() }));
vi.mock("@/services/api", async (orig) => ({
  ...(await orig<typeof import("@/services/api")>()),
  tradingApi: { portfolios: vi.fn(), holdings: vi.fn(), listOrders: vi.fn() },
  complianceApi: { myStatus: vi.fn() },
  marketApi: { statistics: vi.fn() },
}));

const orders = [
  {
    id: 1,
    order_id: "ORD-1",
    credit_type: "reforestation",
    side: "buy",
    status: "open",
    quantity: 150,
    created_at: "2024-03-15T12:00:00Z",
  },
];
const holdings = [
  { id: 1, vintage_year: 2022, quantity: 60, average_cost: 10, total_pnl: 100 },
  {
    id: 2,
    vintage_year: 2023,
    quantity: 40,
    average_cost: 12.5,
    total_pnl: -30,
  },
];

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(useAuth).mockReturnValue({ user: sampleUser } as ReturnType<
    typeof useAuth
  >);
  vi.mocked(tradingApi.portfolios).mockResolvedValue({
    portfolios: [
      { total_value: 1000, total_pnl: 70, total_credits: 100 },
      { total_value: 250, total_pnl: 0, total_credits: 0 },
    ],
  } as never);
  vi.mocked(tradingApi.holdings).mockResolvedValue({ holdings } as never);
  vi.mocked(tradingApi.listOrders).mockResolvedValue({ orders } as never);
  vi.mocked(complianceApi.myStatus).mockResolvedValue({
    is_kyc_approved: true,
    risk_level: "low",
  } as never);
  vi.mocked(marketApi.statistics).mockResolvedValue({
    average_price: 16.4,
    trade_count: 1200,
  } as never);
});

describe("Dashboard page", () => {
  it("greets the user", async () => {
    renderWithRouter(<Dashboard />);
    expect(
      await screen.findByRole("heading", { name: "Welcome back, Ada" }),
    ).toBeInTheDocument();
  });

  it("requests every data source", async () => {
    renderWithRouter(<Dashboard />);
    await screen.findByText("$1,250.00");
    expect(tradingApi.listOrders).toHaveBeenCalledWith({ per_page: 5 });
    expect(marketApi.statistics).toHaveBeenCalledWith({ days: 7 });
    expect(complianceApi.myStatus).toHaveBeenCalled();
  });

  it("summarises value, P&L, credits and market stats", async () => {
    renderWithRouter(<Dashboard />);
    expect(await screen.findByText("$1,250.00")).toBeInTheDocument();
    expect(screen.getByText("+$70.00 all-time")).toBeInTheDocument();
    expect(screen.getByText("100")).toBeInTheDocument();
    expect(screen.getByText("$16.40")).toBeInTheDocument();
    expect(screen.getByText("1,200 trades settled")).toBeInTheDocument();
    expect(screen.getByText("Verified")).toBeInTheDocument();
    expect(screen.getByText("Risk tier: low")).toBeInTheDocument();
  });

  it("styles negative P&L as a loss without a plus sign", async () => {
    vi.mocked(tradingApi.portfolios).mockResolvedValue({
      portfolios: [{ total_value: 100, total_pnl: -25, total_credits: 5 }],
    } as never);
    renderWithRouter(<Dashboard />);
    const trend = await screen.findByText("-$25.00 all-time");
    expect(trend).toHaveClass("text-loss");
  });

  it("lists recent orders and holdings", async () => {
    renderWithRouter(<Dashboard />);
    expect(await screen.findByText("reforestation")).toBeInTheDocument();
    expect(screen.getByText("Open")).toBeInTheDocument();
    expect(screen.getByText("+$100.00")).toBeInTheDocument();
    expect(screen.getByText("-$30.00")).toBeInTheDocument();
  });

  it("shows empty states with calls to action for new accounts", async () => {
    vi.mocked(tradingApi.holdings).mockResolvedValue({ holdings: [] } as never);
    vi.mocked(tradingApi.listOrders).mockResolvedValue({ orders: [] } as never);
    renderWithRouter(<Dashboard />);
    expect(await screen.findByText("No orders yet")).toBeInTheDocument();
    expect(screen.getByText("No holdings yet")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Place an order" }),
    ).toHaveAttribute("href", "/trade");
  });

  it("links to trading, orders and portfolio", async () => {
    renderWithRouter(<Dashboard />);
    await screen.findByText("$1,250.00");
    expect(screen.getByRole("link", { name: /new order/i })).toHaveAttribute(
      "href",
      "/trade",
    );
    expect(
      screen.getByRole("link", { name: /view full portfolio/i }),
    ).toHaveAttribute("href", "/portfolio");
  });

  it("nudges unverified users to complete KYC", async () => {
    vi.mocked(complianceApi.myStatus).mockResolvedValue({
      is_kyc_approved: false,
      risk_level: "medium",
    } as never);
    renderWithRouter(<Dashboard />);
    expect(
      await screen.findByText("Identity verification pending"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Complete verification" }),
    ).toHaveAttribute("href", "/profile");
    expect(screen.getByText("Pending")).toBeInTheDocument();
  });

  it("hides the KYC banner for verified users", async () => {
    renderWithRouter(<Dashboard />);
    await screen.findByText("$1,250.00");
    expect(
      screen.queryByText("Identity verification pending"),
    ).not.toBeInTheDocument();
  });

  it("shows a message when portfolio data cannot be loaded", async () => {
    vi.mocked(tradingApi.portfolios).mockRejectedValue(
      new Error("Portfolio service down"),
    );
    renderWithRouter(<Dashboard />);
    expect(
      await screen.findByText("Portfolio service down"),
    ).toBeInTheDocument();
  });

  it("tolerates other sources failing", async () => {
    vi.mocked(tradingApi.holdings).mockRejectedValue(new Error("x"));
    vi.mocked(tradingApi.listOrders).mockRejectedValue(new Error("x"));
    vi.mocked(complianceApi.myStatus).mockRejectedValue(new Error("x"));
    vi.mocked(marketApi.statistics).mockRejectedValue(new Error("x"));
    renderWithRouter(<Dashboard />);
    expect(await screen.findByText("$1,250.00")).toBeInTheDocument();
    expect(screen.getByText("No market data yet")).toBeInTheDocument();
    expect(screen.getByText("Pending")).toBeInTheDocument();
  });

  it("treats a market-statistics error payload as no data", async () => {
    vi.mocked(marketApi.statistics).mockResolvedValue({
      error: "no trades",
    } as never);
    renderWithRouter(<Dashboard />);
    expect(await screen.findByText("No market data yet")).toBeInTheDocument();
  });
});
