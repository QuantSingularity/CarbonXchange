import React from "react";
import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import LoginScreen from "../../screens/Auth/LoginScreen";
import {
  renderWithStore,
  sampleUser,
} from "../../testUtils/renderWithProviders";
import { authApi } from "../../services/api";

const mockNavigate = jest.fn();
const mockGoBack = jest.fn();
jest.mock("@react-navigation/native", () => ({
  ...jest.requireActual("@react-navigation/native"),
  useNavigation: () => ({ navigate: mockNavigate, goBack: mockGoBack }),
}));

jest.mock("../../services/api", () => ({
  ...jest.requireActual("../../services/api"),
  authApi: { login: jest.fn() },
}));

beforeEach(() => jest.clearAllMocks());

const fill = (email, password) => {
  fireEvent.changeText(screen.getByPlaceholderText("you@company.com"), email);
  fireEvent.changeText(screen.getByPlaceholderText("••••••••"), password);
};

describe("LoginScreen", () => {
  it("renders the form", () => {
    renderWithStore(<LoginScreen />);
    expect(screen.getByText("Welcome back")).toBeTruthy();
    expect(screen.getByPlaceholderText("you@company.com")).toBeTruthy();
    expect(screen.getByPlaceholderText("••••••••").props.secureTextEntry).toBe(
      true,
    );
  });

  it("submits trimmed credentials and stores the user on success", async () => {
    authApi.login.mockResolvedValue({ user: sampleUser });
    const { store } = renderWithStore(<LoginScreen />);

    fill("  ada@example.com  ", "Secret123!");
    fireEvent.press(screen.getByText("Sign in"));

    await waitFor(() =>
      expect(authApi.login).toHaveBeenCalledWith(
        "ada@example.com",
        "Secret123!",
      ),
    );
    await waitFor(() => expect(store.getState().auth.user).toEqual(sampleUser));
  });

  it("shows the server error when login fails", async () => {
    authApi.login.mockRejectedValue(new Error("Invalid credentials"));
    renderWithStore(<LoginScreen />);

    fill("ada@example.com", "wrong");
    fireEvent.press(screen.getByText("Sign in"));

    expect(await screen.findByText("Invalid credentials")).toBeTruthy();
  });

  it("clears a previous error when submitting again", async () => {
    authApi.login.mockRejectedValueOnce(new Error("Nope"));
    authApi.login.mockResolvedValueOnce({ user: sampleUser });
    renderWithStore(<LoginScreen />);

    fill("a@b.co", "x");
    fireEvent.press(screen.getByText("Sign in"));
    await screen.findByText("Nope");

    fireEvent.press(screen.getByText("Sign in"));
    await waitFor(() => expect(screen.queryByText("Nope")).toBeNull());
  });

  it("hides the Sign in label while a request is in flight", () => {
    renderWithStore(<LoginScreen />, { authState: { isLoading: true } });
    expect(screen.queryByText("Sign in")).toBeNull();
  });

  it("links to registration", () => {
    renderWithStore(<LoginScreen />);
    fireEvent.press(screen.getByText("Open one now"));
    expect(mockNavigate).toHaveBeenCalledWith("Register");
  });

  it("goes back with the arrow button", () => {
    renderWithStore(<LoginScreen />);
    fireEvent.press(screen.getByText("arrow-back"));
    expect(mockGoBack).toHaveBeenCalled();
  });
});
