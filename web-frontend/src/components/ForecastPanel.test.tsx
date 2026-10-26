import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AxiosError } from "axios";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ForecastPanel } from "@/components/ForecastPanel";
import { forecastApi } from "@/services/api";

vi.mock("recharts", () => {
  const Pass = ({ children }: { children?: React.ReactNode }) => (
    <div>{children}</div>
  );
  const Null = () => null;
  return {
    ResponsiveContainer: Pass,
    ComposedChart: ({ data }: { data: unknown[] }) => (
      <div data-testid="chart">{data.length} points</div>
    ),
    CartesianGrid: Null,
    XAxis: Null,
    YAxis: Null,
    Tooltip: Null,
    Area: Null,
    Line: Null,
    ReferenceLine: Null,
  };
});
vi.mock("@/services/api", async (orig) => ({
  ...(await orig<typeof import("@/services/api")>()),
  forecastApi: { price: vi.fn() },
}));

const forecast = (o: Record<string, unknown> = {}) => ({
  horizon: 7,
  current_price: 10,
  expected_return_pct: 4.5,
  trend: "bullish",
  predictions: [
    {
      timestamp: "2024-06-16T00:00:00Z",
      predicted_price: 10.5,
      lower: 9.8,
      upper: 11.2,
    },
    {
      timestamp: "2024-06-17T00:00:00Z",
      predicted_price: 11,
      lower: 9.9,
      upper: 12.1,
    },
  ],
  model_info: { directional_accuracy: 0.62 },
  ...o,
});

const backendError = (code: string, message = "msg") =>
  new AxiosError(
    "fail",
    "ERR",
    undefined,
    {},
    {
      status: 503,
      statusText: "",
      headers: {},
      config: {} as never,
      data: { code, message },
    },
  );

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(forecastApi.price).mockResolvedValue(forecast() as never);
});

describe("ForecastPanel", () => {
  it("does nothing without a symbol", () => {
    render(<ForecastPanel symbol="   " />);
    expect(forecastApi.price).not.toHaveBeenCalled();
  });

  it("requests a 7 day forecast for the trimmed symbol", async () => {
    render(<ForecastPanel symbol="  reforestation " />);
    await waitFor(() =>
      expect(forecastApi.price).toHaveBeenCalledWith("reforestation", {
        horizon: 7,
      }),
    );
  });

  it("shows projection, range and trend", async () => {
    render(<ForecastPanel symbol="x" />);
    expect(await screen.findByText("Projected in 7d")).toBeInTheDocument();
    expect(screen.getByText("$11.00")).toBeInTheDocument();
    expect(
      screen.getByText(/95% range \$9\.90 to\s+\$12\.10/),
    ).toBeInTheDocument();
    expect(screen.getByText(/\+4\.5% bullish/)).toHaveClass("text-gain");
    // "Now" + 2 predictions
    expect(screen.getByTestId("chart")).toHaveTextContent("3 points");
  });

  it("styles bearish forecasts as losses without a plus sign", async () => {
    vi.mocked(forecastApi.price).mockResolvedValue(
      forecast({ expected_return_pct: -2.25, trend: "bearish" }) as never,
    );
    render(<ForecastPanel symbol="x" />);
    const trend = await screen.findByText(/-2\.25% bearish/);
    expect(trend).toHaveClass("text-loss");
  });

  it("refetches when another horizon is chosen", async () => {
    render(<ForecastPanel symbol="x" />);
    await screen.findByText("Projected in 7d");
    await userEvent.click(screen.getByRole("button", { name: "30d" }));
    await waitFor(() =>
      expect(forecastApi.price).toHaveBeenLastCalledWith("x", { horizon: 30 }),
    );
  });

  it("explains an untrained model", async () => {
    vi.mocked(forecastApi.price).mockRejectedValue(
      backendError("model_unavailable"),
    );
    render(<ForecastPanel symbol="x" />);
    expect(
      await screen.findByText(
        "The forecasting model has not been trained yet.",
      ),
    ).toBeInTheDocument();
  });

  it("shows the server's message for insufficient data", async () => {
    vi.mocked(forecastApi.price).mockRejectedValue(
      backendError("insufficient_data", "Need 60 observations"),
    );
    render(<ForecastPanel symbol="x" />);
    expect(await screen.findByText("Need 60 observations")).toBeInTheDocument();
  });

  it("falls back to a generic message for unknown errors", async () => {
    vi.mocked(forecastApi.price).mockRejectedValue("boom");
    render(<ForecastPanel symbol="x" />);
    expect(
      await screen.findByText("We couldn't load a forecast."),
    ).toBeInTheDocument();
  });

  it("clears the forecast when the symbol is emptied", async () => {
    const { rerender } = render(<ForecastPanel symbol="x" />);
    await screen.findByText("Projected in 7d");
    rerender(<ForecastPanel symbol="" />);
    await waitFor(() =>
      expect(screen.queryByText("Projected in 7d")).not.toBeInTheDocument(),
    );
  });
});
