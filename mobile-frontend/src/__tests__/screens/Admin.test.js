import React from "react";
import { Alert } from "react-native";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native";
import AdminScreen from "../../screens/Main/AdminScreen";
import { adminApi, complianceApi } from "../../services/api";

jest.mock("../../services/api", () => ({
  ...jest.requireActual("../../services/api"),
  adminApi: {
    users: jest.fn(),
    system: jest.fn(),
    updateUserStatus: jest.fn(),
    unlockUser: jest.fn(),
  },
  complianceApi: { amlSummary: jest.fn() },
}));

const users = [
  {
    id: 1,
    full_name: "Grace Hopper",
    email: "grace@example.com",
    role: "compliance_officer",
    status: "active",
  },
  {
    id: 2,
    full_name: "Alan Turing",
    email: "alan@example.com",
    role: "individual",
    status: "locked",
  },
];

let alertSpy;
beforeEach(() => {
  jest.clearAllMocks();
  alertSpy = jest.spyOn(Alert, "alert").mockImplementation(() => {});
  adminApi.users.mockResolvedValue({ users });
  adminApi.system.mockResolvedValue({
    users: { total: 1234, active: 1000 },
    trading: { orders: 5678, trades: 910 },
  });
  complianceApi.amlSummary.mockResolvedValue({ kyc_approval_rate: 87.5 });
});
afterEach(() => alertSpy.mockRestore());

const lastAlertButtons = () =>
  alertSpy.mock.calls[alertSpy.mock.calls.length - 1][2];

describe("AdminScreen", () => {
  it("shows platform stats and users", async () => {
    render(<AdminScreen />);
    expect(screen.getByText("Loading admin console…")).toBeTruthy();
    expect(await screen.findByText("Grace Hopper")).toBeTruthy();
    expect(adminApi.users).toHaveBeenCalledWith({ per_page: 25 });
    expect(screen.getByText("1,234")).toBeTruthy();
    expect(screen.getByText("1,000 active")).toBeTruthy();
    expect(screen.getByText("5,678")).toBeTruthy();
    expect(screen.getByText("910")).toBeTruthy();
    expect(screen.getByText("+87.50%")).toBeTruthy();
    expect(screen.getByText("Compliance Officer")).toBeTruthy();
  });

  it("shows dashes when stats are unavailable but still lists users", async () => {
    adminApi.system.mockRejectedValue(new Error("x"));
    complianceApi.amlSummary.mockRejectedValue(new Error("y"));
    render(<AdminScreen />);
    expect(await screen.findByText("Grace Hopper")).toBeTruthy();
    expect(screen.getAllByText("-").length).toBe(4);
  });

  it("shows an error with retry when users cannot be loaded", async () => {
    adminApi.users.mockRejectedValueOnce(new Error("Forbidden"));
    render(<AdminScreen />);
    expect(await screen.findByText("Forbidden")).toBeTruthy();
    fireEvent.press(screen.getByText("Try again"));
    expect(await screen.findByText("Grace Hopper")).toBeTruthy();
  });

  describe("user actions", () => {
    it("offers Activate / Suspend / Cancel for non-locked users", async () => {
      render(<AdminScreen />);
      fireEvent.press(await screen.findByText("Grace Hopper"));
      expect(alertSpy).toHaveBeenCalledWith(
        "Grace Hopper",
        "Choose an action",
        expect.any(Array),
      );
      expect(lastAlertButtons().map((b) => b.text)).toEqual([
        "Activate",
        "Suspend",
        "Cancel",
      ]);
    });

    it("adds Unlock for locked users", async () => {
      render(<AdminScreen />);
      fireEvent.press(await screen.findByText("Alan Turing"));
      expect(lastAlertButtons().map((b) => b.text)).toEqual([
        "Activate",
        "Suspend",
        "Unlock",
        "Cancel",
      ]);
    });

    it("suspends a user and reloads", async () => {
      adminApi.updateUserStatus.mockResolvedValue({});
      render(<AdminScreen />);
      fireEvent.press(await screen.findByText("Grace Hopper"));
      await act(async () => {
        await lastAlertButtons()
          .find((b) => b.text === "Suspend")
          .onPress();
      });
      expect(adminApi.updateUserStatus).toHaveBeenCalledWith(1, "suspended");
      await waitFor(() => expect(adminApi.users).toHaveBeenCalledTimes(2));
    });

    it("activates a user", async () => {
      adminApi.updateUserStatus.mockResolvedValue({});
      render(<AdminScreen />);
      fireEvent.press(await screen.findByText("Alan Turing"));
      await act(async () => {
        await lastAlertButtons()
          .find((b) => b.text === "Activate")
          .onPress();
      });
      expect(adminApi.updateUserStatus).toHaveBeenCalledWith(2, "active");
    });

    it("unlocks a locked user", async () => {
      adminApi.unlockUser.mockResolvedValue({});
      render(<AdminScreen />);
      fireEvent.press(await screen.findByText("Alan Turing"));
      await act(async () => {
        await lastAlertButtons()
          .find((b) => b.text === "Unlock")
          .onPress();
      });
      expect(adminApi.unlockUser).toHaveBeenCalledWith(2);
    });

    it("reports a failed status update", async () => {
      adminApi.updateUserStatus.mockRejectedValue(
        new Error("Cannot suspend self"),
      );
      render(<AdminScreen />);
      fireEvent.press(await screen.findByText("Grace Hopper"));
      await act(async () => {
        await lastAlertButtons()
          .find((b) => b.text === "Suspend")
          .onPress();
      });
      expect(alertSpy).toHaveBeenLastCalledWith(
        "Couldn't update user",
        "Cannot suspend self",
      );
    });

    it("reports a failed unlock", async () => {
      adminApi.unlockUser.mockRejectedValue(new Error("Not locked"));
      render(<AdminScreen />);
      fireEvent.press(await screen.findByText("Alan Turing"));
      await act(async () => {
        await lastAlertButtons()
          .find((b) => b.text === "Unlock")
          .onPress();
      });
      expect(alertSpy).toHaveBeenLastCalledWith(
        "Couldn't unlock user",
        "Not locked",
      );
    });
  });
});
