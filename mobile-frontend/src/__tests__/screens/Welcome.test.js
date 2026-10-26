import React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import WelcomeScreen from "../../screens/WelcomeScreen";

const mockNavigate = jest.fn();
jest.mock("@react-navigation/native", () => ({
  ...jest.requireActual("@react-navigation/native"),
  useNavigation: () => ({ navigate: mockNavigate }),
}));

beforeEach(() => mockNavigate.mockClear());

describe("WelcomeScreen", () => {
  it("shows the brand, headline and value propositions", () => {
    render(<WelcomeScreen />);
    expect(screen.getByText("CarbonXchange")).toBeTruthy();
    expect(
      screen.getByText("A regulated exchange for the credits that offset it."),
    ).toBeTruthy();
    expect(screen.getByText("Discover verified projects")).toBeTruthy();
    expect(screen.getByText("Trade transparently")).toBeTruthy();
    expect(screen.getByText("Retire & report")).toBeTruthy();
  });

  it("navigates to Register from the primary call to action", () => {
    render(<WelcomeScreen />);
    fireEvent.press(screen.getByText("Open an account"));
    expect(mockNavigate).toHaveBeenCalledWith("Register");
  });

  it("navigates to Login from the secondary call to action", () => {
    render(<WelcomeScreen />);
    fireEvent.press(screen.getByText("Sign in"));
    expect(mockNavigate).toHaveBeenCalledWith("Login");
  });
});
