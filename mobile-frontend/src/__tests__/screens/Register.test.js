import React from "react";
import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import RegisterScreen from "../../screens/Auth/RegisterScreen";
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
  authApi: { register: jest.fn() },
}));

beforeEach(() => jest.clearAllMocks());

const STRONG = "Str0ng!Pass";

function fillForm({ password = STRONG, confirm = password } = {}) {
  const inputs = screen.UNSAFE_getAllByType(require("react-native").TextInput);
  // Order: first, last, email, phone, [company], password, confirm
  const byPlaceholder = (p) => screen.getByPlaceholderText(p);
  fireEvent.changeText(inputs[0], "Ada");
  fireEvent.changeText(inputs[1], "Lovelace");
  fireEvent.changeText(byPlaceholder("you@company.com"), "  ada@example.com ");
  fireEvent.changeText(inputs[inputs.length - 2], password);
  fireEvent.changeText(inputs[inputs.length - 1], confirm);
}

describe("RegisterScreen", () => {
  it("defaults to an individual account without a company field", () => {
    renderWithStore(<RegisterScreen />);
    expect(screen.getByText("Open an account")).toBeTruthy();
    expect(screen.queryByText("Company name")).toBeNull();
  });

  it("reveals the company field for corporate accounts", () => {
    renderWithStore(<RegisterScreen />);
    fireEvent.press(screen.getByText("Corporate"));
    expect(screen.getByText("Company name")).toBeTruthy();
    fireEvent.press(screen.getByText("Individual"));
    expect(screen.queryByText("Company name")).toBeNull();
  });

  it("marks password rules as the user types", () => {
    renderWithStore(<RegisterScreen />);
    const unmet = () => screen.getAllByText("ellipse-outline").length;
    const met = () => screen.queryAllByText("checkmark-circle").length;
    expect(unmet()).toBe(5);
    expect(met()).toBe(0);

    const inputs = screen.UNSAFE_getAllByType(
      require("react-native").TextInput,
    );
    fireEvent.changeText(inputs[inputs.length - 2], STRONG);
    expect(met()).toBe(5);
  });

  it("rejects mismatching passwords without calling the API", () => {
    renderWithStore(<RegisterScreen />);
    fillForm({ confirm: "different" });
    fireEvent.press(screen.getByText("Create account"));
    expect(screen.getByText("Passwords don't match.")).toBeTruthy();
    expect(authApi.register).not.toHaveBeenCalled();
  });

  it.each([
    ["short", "Ab1!"],
    ["no uppercase", "lowercase1!"],
    ["no lowercase", "UPPERCASE1!"],
    ["no digit", "NoDigits!!"],
    ["no special char", "NoSpecial11"],
  ])("rejects a weak password (%s)", (_label, pw) => {
    renderWithStore(<RegisterScreen />);
    fillForm({ password: pw });
    fireEvent.press(screen.getByText("Create account"));
    expect(
      screen.getByText("Your password doesn't meet the requirements below."),
    ).toBeTruthy();
    expect(authApi.register).not.toHaveBeenCalled();
  });

  it("registers an individual and omits company_name", async () => {
    authApi.register.mockResolvedValue({ user: sampleUser });
    const { store } = renderWithStore(<RegisterScreen />);
    fillForm();
    fireEvent.press(screen.getByText("Create account"));

    await waitFor(() => expect(authApi.register).toHaveBeenCalledTimes(1));
    expect(authApi.register).toHaveBeenCalledWith({
      email: "ada@example.com",
      password: STRONG,
      first_name: "Ada",
      last_name: "Lovelace",
      phone_number: undefined,
      company_name: undefined,
    });
    await waitFor(() => expect(store.getState().auth.user).toEqual(sampleUser));
  });

  it("includes the company name for corporate accounts", async () => {
    authApi.register.mockResolvedValue({ user: sampleUser });
    renderWithStore(<RegisterScreen />);
    fireEvent.press(screen.getByText("Corporate"));
    fireEvent.changeText(
      screen.getByPlaceholderText("Acme Industries, Inc."),
      "Acme",
    );
    fillForm();
    fireEvent.press(screen.getByText("Create account"));

    await waitFor(() => expect(authApi.register).toHaveBeenCalled());
    expect(authApi.register.mock.calls[0][0].company_name).toBe("Acme");
  });

  it("shows the server error when registration fails", async () => {
    authApi.register.mockRejectedValue(new Error("Email already registered"));
    renderWithStore(<RegisterScreen />);
    fillForm();
    fireEvent.press(screen.getByText("Create account"));
    expect(await screen.findByText("Email already registered")).toBeTruthy();
  });

  it("links to sign in and supports going back", () => {
    renderWithStore(<RegisterScreen />);
    fireEvent.press(screen.getByText("Sign in"));
    expect(mockNavigate).toHaveBeenCalledWith("Login");
    fireEvent.press(screen.getByText("arrow-back"));
    expect(mockGoBack).toHaveBeenCalled();
  });
});
