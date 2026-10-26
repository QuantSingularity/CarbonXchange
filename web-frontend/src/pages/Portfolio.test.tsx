import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import Portfolio from "@/pages/Portfolio";
import { tradingApi } from "@/services/api";
import { renderWithRouter } from "@/test/utils";

vi.mock("recharts", async (orig) => {
  // Real recharts renders nothing useful in jsdom (zero-size container).
  const actual = await orig<typeof import("recharts")>();
  return {
    ...actual,
    ResponsiveContainer: ({ children }: { children: React.ReactNode }) => (
      <div data-testid="chart">{children}</div>
    ),
    PieChart: ({ children }: { children: React.ReactNode }) => (
      <div>{children}</div>
    ),
    Pie: ({ data }: { data: { name: string }[] }) => (
      <div data-testid="pie">{data.map((d) => d.name).join("|")}</div>
    ),
    Cell: () => null,
    Tooltip: () => null,
    Legend: () => null,
  };
});
vi.mock("@/services/api", async (orig) => ({
  ...(await orig<typeof import("@/services/api")>()),
  tradingApi: { portfolios: vi.fn(), holdings: vi.fn() },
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
    current_price: 12,
    current_value: 720,
    total_pnl: 120,
    pnl_percentage: 20,
    currency: "USD",
  },
  {
    id: 2,
    vintage_year: null,
    quantity: 40,
    average_cost: 14,
    current_price: null,
    current_value: 0,
    total_pnl: -30,
    pnl_percentage: -6.25,
    currency: "USD",
  },
];

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(tradingApi.portfolios).mockResolvedValue({ portfolios } as never);
  vi.mocked(tradingApi.holdings).mockResolvedValue({ holdings } as never);
});

describe("Portfolio page", () => {
  it("aggregates totals across portfolios", async () => {
    renderWithRouter(<Portfolio />);
    expect(await screen.findByText("$1,500.50")).toBeInTheDocument();
    expect(screen.getByText("+$99.75")).toBeInTheDocument();
    expect(screen.getByText("100")).toBeInTheDocument();
    expect(screen.getByText("2")).toBeInTheDocument();
  });

  it("renders holdings with P&L and placeholders for missing prices", async () => {
    renderWithRouter(<Portfolio />);
    expect(await screen.findByText("2022")).toBeInTheDocument();
    expect(screen.getByText("$12.00")).toBeInTheDocument();
    expect(screen.getAllByText("$720.00").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/\+\$120\.00/)).toBeInTheDocument();
    expect(screen.getByText(/-\$30\.00/)).toBeInTheDocument();
    expect(screen.getAllByText("-").length).toBeGreaterThanOrEqual(1);
  });

  it("charts only holdings with positive value", async () => {
    renderWithRouter(<Portfolio />);
    expect(await screen.findByTestId("pie")).toHaveTextContent("Vintage 2022");
    expect(screen.getByTestId("pie")).not.toHaveTextContent("Holding 2");
  });

  it("shows 'Nothing to chart yet' when no holding has value", async () => {
    vi.mocked(tradingApi.holdings).mockResolvedValue({
      holdings: [{ ...holdings[0], current_value: 0 }],
    } as never);
    renderWithRouter(<Portfolio />);
    expect(
      await screen.findByText("Nothing to chart yet."),
    ).toBeInTheDocument();
  });

  it("shows an empty state that links to the trade desk", async () => {
    vi.mocked(tradingApi.holdings).mockResolvedValue({ holdings: [] } as never);
    renderWithRouter(<Portfolio />);
    expect(await screen.findByText("No holdings yet")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Go to trade desk" }),
    ).toHaveAttribute("href", "/trade");
  });

  it("links to the transaction history", async () => {
    renderWithRouter(<Portfolio />);
    await screen.findByText("$1,500.50");
    expect(
      screen.getByRole("link", { name: /view transaction history/i }),
    ).toHaveAttribute("href", "/transactions");
  });

  it("shows an error and retries", async () => {
    vi.mocked(tradingApi.holdings).mockRejectedValueOnce(new Error("Boom"));
    renderWithRouter(<Portfolio />);
    expect(await screen.findByText("Boom")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("$1,500.50")).toBeInTheDocument();
  });
});
