import React from "react";
import {
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native";
import ForecastCard from "../../components/ForecastCard";
import { forecastApi } from "../../services/api";

jest.mock("../../services/api", () => ({
  forecastApi: { price: jest.fn() },
  apiErrorCode: jest.fn((e) => e?.code),
  apiErrorMessage: jest.fn((e, fallback) => e?.message || fallback),
}));

const forecast = (overrides = {}) => ({
  horizon: 7,
  current_price: 10,
  expected_return_pct: 4.5,
  trend: "bullish",
  predictions: [
    { step: 1, predicted_price: 10.5, lower: 9.8, upper: 11.2 },
    { step: 2, predicted_price: 11.0, lower: 9.9, upper: 12.1 },
  ],
  ...overrides,
});

beforeEach(() => {
  jest.clearAllMocks();
});

describe("ForecastCard", () => {
  it("renders nothing without a symbol", () => {
    const { toJSON } = render(<ForecastCard symbol="   " />);
    expect(toJSON()).toBeNull();
    expect(forecastApi.price).not.toHaveBeenCalled();
  });

  it("requests a 7-day forecast for the trimmed symbol", async () => {
    forecastApi.price.mockResolvedValue(forecast());
    render(<ForecastCard symbol="  reforestation " />);
    await waitFor(() =>
      expect(forecastApi.price).toHaveBeenCalledWith("reforestation", {
        horizon: 7,
      }),
    );
  });

  it("renders the projected price, range, trend and disclaimer", async () => {
    forecastApi.price.mockResolvedValue(forecast());
    render(<ForecastCard symbol="x" />);
    expect(await screen.findByText("Projected in 7d")).toBeTruthy();
    expect(screen.getByText("$11.00")).toBeTruthy();
    expect(screen.getByText(/95% range \$9\.90 to\s+\$12\.10/)).toBeTruthy();
    expect(screen.getByText("+4.5% bullish")).toBeTruthy();
    expect(
      screen.getByText("Statistical estimate only, not financial advice."),
    ).toBeTruthy();
  });

  it("omits the plus sign for negative returns", async () => {
    forecastApi.price.mockResolvedValue(
      forecast({ expected_return_pct: -2.25, trend: "bearish" }),
    );
    render(<ForecastCard symbol="x" />);
    expect(await screen.findByText("-2.25% bearish")).toBeTruthy();
  });

  it("refetches when a different horizon chip is chosen", async () => {
    forecastApi.price.mockResolvedValue(forecast());
    render(<ForecastCard symbol="x" />);
    await screen.findByText("Projected in 7d");

    fireEvent.press(screen.getByText("30d"));
    await waitFor(() =>
      expect(forecastApi.price).toHaveBeenLastCalledWith("x", { horizon: 30 }),
    );
    expect(forecastApi.price).toHaveBeenCalledTimes(2);
  });

  it("explains when the model has not been trained", async () => {
    forecastApi.price.mockRejectedValue({ code: "model_unavailable" });
    render(<ForecastCard symbol="x" />);
    expect(
      await screen.findByText(
        "The forecasting model has not been trained yet.",
      ),
    ).toBeTruthy();
  });

  it("shows the server message for other failures", async () => {
    forecastApi.price.mockRejectedValue({ message: "Not enough history" });
    render(<ForecastCard symbol="x" />);
    expect(await screen.findByText("Not enough history")).toBeTruthy();
  });

  it("shows a fallback when the response has no predictions", async () => {
    forecastApi.price.mockResolvedValue(forecast({ predictions: [] }));
    render(<ForecastCard symbol="x" />);
    expect(await screen.findByText("No forecast available.")).toBeTruthy();
  });

  it("draws the forecast chart once the container has a width", async () => {
    forecastApi.price.mockResolvedValue(forecast());
    const { UNSAFE_getAllByType } = render(<ForecastCard symbol="x" />);
    await screen.findByText("Projected in 7d");

    // No chart before layout information is available.
    expect(screen.toJSON()).not.toBeNull();
    const { View } = require("react-native");
    const chartHost = UNSAFE_getAllByType(View).find(
      (node) => typeof node.props.onLayout === "function",
    );
    expect(chartHost).toBeDefined();

    fireEvent(chartHost, "layout", {
      nativeEvent: { layout: { width: 300, height: 110 } },
    });

    const polygon = screen.UNSAFE_getByType(
      require("react-native-svg").Polygon,
    );
    const polyline = screen.UNSAFE_getByType(
      require("react-native-svg").Polyline,
    );
    // current price + 2 predictions => 3 points on the line
    expect(polyline.props.points.split(" ")).toHaveLength(3);
    // band = upper edge (3 pts) + lower edge reversed (3 pts)
    expect(polygon.props.points.split(" ")).toHaveLength(6);
    // the line starts at x=0 and ends at the right edge
    expect(polyline.props.points.split(" ")[0].startsWith("0,")).toBe(true);
    expect(polyline.props.points.split(" ")[2].startsWith("300,")).toBe(true);
  });

  it("ignores a response that arrives after unmount", async () => {
    let resolve;
    forecastApi.price.mockReturnValue(
      new Promise((r) => {
        resolve = r;
      }),
    );
    const { unmount } = render(<ForecastCard symbol="x" />);
    unmount();
    await expect(
      Promise.resolve().then(() => resolve(forecast())),
    ).resolves.toBeUndefined();
  });
});
