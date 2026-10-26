import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { AiModelsPanel } from "@/components/AiModelsPanel";
import { forecastApi } from "@/services/api";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/services/api", async (orig) => ({
  ...(await orig<typeof import("@/services/api")>()),
  forecastApi: { status: vi.fn(), train: vi.fn() },
}));

const status = (o: Record<string, unknown> = {}) => ({
  min_history_points: 60,
  price_model: {
    ready: true,
    trained_at: "2024-06-01T00:00:00Z",
    source: "database",
    samples: 1200,
    metrics: { ensemble: { directional_accuracy: 0.61, mae: 0.5, rmse: 0.7 } },
  },
  demand_model: { ready: false, trained_at: null, samples: 0 },
  symbols: { reforestation: 120, blue_carbon: 80 },
  ...o,
});

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(forecastApi.status).mockResolvedValue(status() as never);
});

describe("AiModelsPanel", () => {
  it("shows model readiness", async () => {
    render(<AiModelsPanel />);
    expect(
      await screen.findByText("Price forecasting model"),
    ).toBeInTheDocument();
    expect(screen.getByText("Ready")).toBeInTheDocument();
    expect(screen.getByText("Not trained")).toBeInTheDocument();
    expect(screen.getByText(/at least 60 daily/)).toBeInTheDocument();
  });

  it("shows an error and retries", async () => {
    vi.mocked(forecastApi.status).mockRejectedValueOnce(
      new Error("Unavailable"),
    );
    render(<AiModelsPanel />);
    expect(await screen.findByText("Unavailable")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(
      await screen.findByText("Price forecasting model"),
    ).toBeInTheDocument();
  });

  it("trains on market history, optionally for one symbol", async () => {
    vi.mocked(forecastApi.train).mockResolvedValue({} as never);
    render(<AiModelsPanel />);
    await screen.findByText("Price forecasting model");
    await userEvent.type(screen.getByLabelText(/Symbol/), " reforestation ");
    await userEvent.click(
      screen.getByRole("button", { name: "Train on market history" }),
    );
    await waitFor(() =>
      expect(forecastApi.train).toHaveBeenCalledWith({
        model: "price",
        source: "database",
        symbol: "reforestation",
      }),
    );
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Training completed."),
    );
    await waitFor(() => expect(forecastApi.status).toHaveBeenCalledTimes(2));
  });

  it("omits the symbol when none is entered", async () => {
    vi.mocked(forecastApi.train).mockResolvedValue({} as never);
    render(<AiModelsPanel />);
    await screen.findByText("Price forecasting model");
    await userEvent.click(
      screen.getByRole("button", { name: "Train on market history" }),
    );
    await waitFor(() =>
      expect(forecastApi.train).toHaveBeenCalledWith({
        model: "price",
        source: "database",
        symbol: undefined,
      }),
    );
  });

  it("trains on synthetic data without a symbol, even if one is typed", async () => {
    vi.mocked(forecastApi.train).mockResolvedValue({} as never);
    render(<AiModelsPanel />);
    await screen.findByText("Price forecasting model");
    await userEvent.type(screen.getByLabelText(/Symbol/), "x");
    await userEvent.click(
      screen.getByRole("button", { name: "Train on synthetic data" }),
    );
    await waitFor(() =>
      expect(forecastApi.train).toHaveBeenCalledWith({
        model: "price",
        source: "synthetic",
        symbol: undefined,
      }),
    );
  });

  it("trains the demand model", async () => {
    vi.mocked(forecastApi.train).mockResolvedValue({} as never);
    render(<AiModelsPanel />);
    await screen.findByText("Price forecasting model");
    await userEvent.click(
      screen.getByRole("button", { name: "Train demand model" }),
    );
    await waitFor(() =>
      expect(forecastApi.train).toHaveBeenCalledWith({ model: "demand" }),
    );
  });

  it("reports training failures and re-enables the buttons", async () => {
    vi.mocked(forecastApi.train).mockRejectedValue(
      new Error("Not enough data"),
    );
    render(<AiModelsPanel />);
    await screen.findByText("Price forecasting model");
    await userEvent.click(
      screen.getByRole("button", { name: "Train demand model" }),
    );
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Not enough data"),
    );
    expect(
      screen.getByRole("button", { name: "Train demand model" }),
    ).toBeEnabled();
  });

  it("disables every training button while a job runs", async () => {
    vi.mocked(forecastApi.train).mockReturnValue(new Promise(() => {}));
    render(<AiModelsPanel />);
    await screen.findByText("Price forecasting model");
    await userEvent.click(
      screen.getByRole("button", { name: "Train demand model" }),
    );
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Train on synthetic data" }),
      ).toBeDisabled(),
    );
    expect(
      screen.getByRole("button", { name: "Train on market history" }),
    ).toBeDisabled();
  });
});
