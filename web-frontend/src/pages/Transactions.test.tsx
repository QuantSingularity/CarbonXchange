import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Transactions from "@/pages/Transactions";
import { tradingApi } from "@/services/api";
import { renderWithRouter } from "@/test/utils";

vi.mock("@/services/api", async (orig) => ({
  ...(await orig<typeof import("@/services/api")>()),
  tradingApi: { listTrades: vi.fn() },
}));

const trade = (o: Record<string, unknown> = {}) => ({
  id: 1,
  trade_id: "TRD-1",
  credit_type: "blue_carbon",
  quantity: 40,
  price: 15,
  total_value: 600,
  currency: "USD",
  status: "settled",
  executed_at: "2024-03-15T12:00:00Z",
  settlement_date: "2024-03-17T12:00:00Z",
  ...o,
});

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(tradingApi.listTrades).mockResolvedValue({
    trades: [trade()],
    pages: 1,
  } as never);
});

afterEach(() => vi.unstubAllGlobals());

describe("Transactions page", () => {
  it("renders trades", async () => {
    renderWithRouter(<Transactions />);
    expect(await screen.findByText("TRD-1")).toBeInTheDocument();
    expect(tradingApi.listTrades).toHaveBeenCalledWith({
      page: 1,
      per_page: 20,
    });
    expect(screen.getByText("blue_carbon")).toBeInTheDocument();
    expect(screen.getByText("40")).toBeInTheDocument();
    expect(screen.getByText("$15.00")).toBeInTheDocument();
    expect(screen.getByText("$600.00")).toBeInTheDocument();
    expect(screen.getByText("Settled")).toBeInTheDocument();
  });

  it("shows Pending for unsettled trades and a dash for unknown credit types", async () => {
    vi.mocked(tradingApi.listTrades).mockResolvedValue({
      trades: [trade({ settlement_date: null, credit_type: undefined })],
      pages: 1,
    } as never);
    renderWithRouter(<Transactions />);
    expect(await screen.findByText("Pending")).toBeInTheDocument();
    expect(screen.getByText("-")).toBeInTheDocument();
  });

  it("shows an empty state and disables export", async () => {
    vi.mocked(tradingApi.listTrades).mockResolvedValue({
      trades: [],
      pages: 1,
    } as never);
    renderWithRouter(<Transactions />);
    expect(await screen.findByText("No transactions yet")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /export csv/i })).toBeDisabled();
  });

  it("shows an error and retries", async () => {
    vi.mocked(tradingApi.listTrades).mockRejectedValueOnce(
      new Error("Timeout"),
    );
    renderWithRouter(<Transactions />);
    expect(await screen.findByText("Timeout")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("TRD-1")).toBeInTheDocument();
  });

  it("paginates", async () => {
    vi.mocked(tradingApi.listTrades).mockResolvedValue({
      trades: [trade()],
      pages: 2,
    } as never);
    renderWithRouter(<Transactions />);
    await screen.findByText("TRD-1");
    await userEvent.click(screen.getByRole("button", { name: "2" }));
    await waitFor(() =>
      expect(tradingApi.listTrades).toHaveBeenLastCalledWith({
        page: 2,
        per_page: 20,
      }),
    );
  });

  describe("CSV export", () => {
    const exportCsv = async () => {
      let captured = "";
      class FakeBlob {
        constructor(parts: string[]) {
          captured = parts.join("");
        }
      }
      vi.stubGlobal("Blob", FakeBlob);
      const createUrl = vi.fn(() => "blob:fake");
      const revoke = vi.fn();
      Object.assign(URL, {
        createObjectURL: createUrl,
        revokeObjectURL: revoke,
      });
      const click = vi
        .spyOn(HTMLAnchorElement.prototype, "click")
        .mockImplementation(function (this: HTMLAnchorElement) {
          expect(this.download).toBe("carbonxchange-transactions.csv");
          expect(this.href).toContain("blob:fake");
        });

      await userEvent.click(
        await screen.findByRole("button", { name: /export csv/i }),
      );
      expect(click).toHaveBeenCalledTimes(1);
      expect(revoke).toHaveBeenCalledWith("blob:fake");
      return captured;
    };

    it("downloads a CSV with a header and one row per trade", async () => {
      renderWithRouter(<Transactions />);
      const csv = await exportCsv();
      const [header, row] = csv.split("\n");
      expect(header).toBe(
        "Trade ID,Credit type,Quantity,Price,Total,Status,Executed at,Settlement date",
      );
      expect(row).toBe(
        "TRD-1,blue_carbon,40,15,600,settled,2024-03-15T12:00:00Z,2024-03-17T12:00:00Z",
      );
    });

    it("quotes values containing commas, quotes or newlines", async () => {
      vi.mocked(tradingApi.listTrades).mockResolvedValue({
        trades: [
          trade({ credit_type: 'wind, "solar"\nmix', settlement_date: null }),
        ],
        pages: 1,
      } as never);
      renderWithRouter(<Transactions />);
      const csv = await exportCsv();
      expect(csv).toContain('"wind, ""solar""\nmix"');
      expect(csv.trimEnd().endsWith(",")).toBe(true);
    });
  });
});
