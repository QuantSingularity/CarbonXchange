import React from "react";
import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import RootNavigator from "../../navigation/RootNavigator";
import {
  renderWithStore,
  sampleUser,
} from "../../testUtils/renderWithProviders";
import { authApi, tokenStorage } from "../../services/api";

// Keep the heavy data screens out of the navigation tests: we only care
// that the right navigator/screen is shown for the auth state.
jest.mock("../../screens/Main/DashboardScreen", () => {
  const { Text } = require("react-native");
  const DashboardScreen = () => <Text>DashboardScreen</Text>;
  return DashboardScreen;
});
jest.mock("../../screens/Main/MarketplaceScreen", () => {
  const { Text } = require("react-native");
  const MarketplaceScreen = () => <Text>MarketplaceScreen</Text>;
  return MarketplaceScreen;
});
jest.mock("../../screens/Main/TradingScreen", () => {
  const { Text } = require("react-native");
  const TradingScreen = () => <Text>TradingScreen</Text>;
  return TradingScreen;
});
jest.mock("../../screens/Main/PortfolioScreen", () => {
  const { Text } = require("react-native");
  const PortfolioScreen = () => <Text>PortfolioScreen</Text>;
  return PortfolioScreen;
});
jest.mock("../../screens/Main/MoreScreen", () => {
  const { Text } = require("react-native");
  const MoreScreen = () => <Text>MoreScreen</Text>;
  return MoreScreen;
});

jest.mock("../../services/api", () => ({
  ...jest.requireActual("../../services/api"),
  authApi: { me: jest.fn(), login: jest.fn(), logout: jest.fn() },
  tokenStorage: { getAccess: jest.fn(), clear: jest.fn() },
}));

beforeEach(() => {
  jest.clearAllMocks();
  tokenStorage.getAccess.mockResolvedValue(null);
});

// RootNavigator always re-validates the session on mount, so "signed in"
// tests must present a stored token that the API accepts.
const signedIn = () => {
  tokenStorage.getAccess.mockResolvedValue("token");
  authApi.me.mockResolvedValue(sampleUser);
};

describe("RootNavigator", () => {
  it("shows the loading screen while bootstrapping", () => {
    renderWithStore(<RootNavigator />, {
      authState: { isBootstrapping: true },
    });
    expect(screen.getByText("Loading CarbonXchange…")).toBeTruthy();
  });

  it("kicks off bootstrapAuth on mount", async () => {
    renderWithStore(<RootNavigator />, {
      authState: { isBootstrapping: true },
    });
    await waitFor(() => expect(tokenStorage.getAccess).toHaveBeenCalled());
  });

  it("lands on the Welcome screen when there is no stored session", async () => {
    renderWithStore(<RootNavigator />, {
      authState: { isBootstrapping: true },
    });
    expect(await screen.findByText("Open an account")).toBeTruthy();
    expect(screen.getByText("Discover verified projects")).toBeTruthy();
    expect(screen.queryByText("DashboardScreen")).toBeNull();
  });

  it("goes straight to the app when a stored session is valid", async () => {
    signedIn();
    renderWithStore(<RootNavigator />, {
      authState: { isBootstrapping: true },
    });
    expect(await screen.findByText("DashboardScreen")).toBeTruthy();
    expect(screen.queryByText("Open an account")).toBeNull();
  });

  it("falls back to Welcome when the stored token is rejected", async () => {
    tokenStorage.getAccess.mockResolvedValue("expired");
    authApi.me.mockRejectedValue(new Error("expired"));
    renderWithStore(<RootNavigator />, {
      authState: { isBootstrapping: true },
    });
    expect(await screen.findByText("Open an account")).toBeTruthy();
    expect(tokenStorage.clear).toHaveBeenCalled();
  });

  it("shows the five bottom tabs to signed-in users", async () => {
    signedIn();
    renderWithStore(<RootNavigator />, {
      authState: { user: sampleUser, isBootstrapping: false },
    });
    expect(await screen.findByText("DashboardScreen")).toBeTruthy();
    ["Dashboard", "Marketplace", "Trade", "Portfolio", "More"].forEach((tab) =>
      expect(screen.getAllByText(tab).length).toBeGreaterThanOrEqual(1),
    );
  });

  it("switches tabs", async () => {
    signedIn();
    renderWithStore(<RootNavigator />, {
      authState: { user: sampleUser, isBootstrapping: false },
    });
    await screen.findByText("DashboardScreen");
    fireEvent.press(screen.getAllByText("Marketplace")[0]);
    expect(await screen.findByText("MarketplaceScreen")).toBeTruthy();
    fireEvent.press(screen.getAllByText("Trade")[0]);
    expect(await screen.findByText("TradingScreen")).toBeTruthy();
    fireEvent.press(screen.getAllByText("Portfolio")[0]);
    expect(await screen.findByText("PortfolioScreen")).toBeTruthy();
    fireEvent.press(screen.getAllByText("More")[0]);
    expect(await screen.findByText("MoreScreen")).toBeTruthy();
  });

  it("drops a signed-in user back to Welcome when the stored session is gone", async () => {
    renderWithStore(<RootNavigator />, {
      authState: { user: sampleUser, isBootstrapping: false },
    });
    expect(await screen.findByText("Open an account")).toBeTruthy();
  });

  it("moves between the Welcome, Login and Register screens", async () => {
    renderWithStore(<RootNavigator />, {
      authState: { isBootstrapping: true },
    });
    fireEvent.press(await screen.findByText("Sign in"));
    expect(await screen.findByText("Welcome back")).toBeTruthy();

    fireEvent.press(screen.getByText("Open one now"));
    expect(
      await screen.findByText("Takes about two minutes", { exact: false }),
    ).toBeTruthy();
  });
});
