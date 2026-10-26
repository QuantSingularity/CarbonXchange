import React from "react";
import { fireEvent, screen } from "@testing-library/react-native";
import MoreScreen from "../../screens/Main/MoreScreen";
import {
  renderWithStore,
  sampleUser,
} from "../../testUtils/renderWithProviders";

const mockNavigate = jest.fn();
jest.mock("@react-navigation/native", () => ({
  ...jest.requireActual("@react-navigation/native"),
  useNavigation: () => ({ navigate: mockNavigate }),
}));

beforeEach(() => mockNavigate.mockClear());

describe("MoreScreen", () => {
  it("shows the user's name, email and initials", () => {
    renderWithStore(<MoreScreen />, { authState: { user: sampleUser } });
    expect(screen.getByText("Ada Lovelace")).toBeTruthy();
    expect(screen.getByText("ada@example.com")).toBeTruthy();
    expect(screen.getByText("AL")).toBeTruthy();
  });

  it("lists the standard menu for regular users (no admin console)", () => {
    renderWithStore(<MoreScreen />, { authState: { user: sampleUser } });
    [
      "Order history",
      "Transactions",
      "Compliance",
      "Profile & settings",
    ].forEach((label) => expect(screen.getByText(label)).toBeTruthy());
    expect(screen.queryByText("Admin console")).toBeNull();
  });

  it.each(["admin", "compliance_officer", "auditor"])(
    "adds the admin console for the %s role",
    (role) => {
      renderWithStore(<MoreScreen />, {
        authState: { user: { ...sampleUser, role } },
      });
      expect(screen.getByText("Admin console")).toBeTruthy();
    },
  );

  it.each([
    ["Order history", "Orders"],
    ["Transactions", "Transactions"],
    ["Compliance", "Compliance"],
    ["Profile & settings", "Profile"],
  ])("navigates from '%s' to %s", (label, route) => {
    renderWithStore(<MoreScreen />, { authState: { user: sampleUser } });
    fireEvent.press(screen.getByText(label));
    expect(mockNavigate).toHaveBeenCalledWith(route);
  });

  it("navigates to Admin for staff", () => {
    renderWithStore(<MoreScreen />, {
      authState: { user: { ...sampleUser, role: "admin" } },
    });
    fireEvent.press(screen.getByText("Admin console"));
    expect(mockNavigate).toHaveBeenCalledWith("Admin");
  });

  it("does not crash when there is no user", () => {
    renderWithStore(<MoreScreen />);
    expect(screen.getByText("U")).toBeTruthy();
    expect(screen.queryByText("Admin console")).toBeNull();
  });
});
