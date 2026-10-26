import React from "react";
import { Alert } from "react-native";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import ProfileScreen from "../../screens/Main/ProfileScreen";
import {
  renderWithStore,
  sampleUser,
} from "../../testUtils/renderWithProviders";
import { authApi, userApi } from "../../services/api";

jest.mock("../../services/api", () => ({
  ...jest.requireActual("../../services/api"),
  authApi: {
    changePassword: jest.fn(),
    verifyEmail: jest.fn(),
    logout: jest.fn(),
    me: jest.fn(),
  },
  userApi: { updateMyProfile: jest.fn() },
}));

let alertSpy;
beforeEach(() => {
  jest.clearAllMocks();
  alertSpy = jest.spyOn(Alert, "alert").mockImplementation(() => {});
  authApi.me.mockResolvedValue(sampleUser);
});
afterEach(() => alertSpy.mockRestore());

const render = (userOverrides = {}) =>
  renderWithStore(<ProfileScreen />, {
    authState: { user: { ...sampleUser, ...userOverrides } },
  });

describe("ProfileScreen header", () => {
  it("shows the user's identity and role", () => {
    render();
    expect(screen.getByText("Ada Lovelace")).toBeTruthy();
    expect(screen.getByText("Individual · ada@example.com")).toBeTruthy();
    expect(screen.getByText("AL")).toBeTruthy();
  });

  it("pre-fills the form from the user and their profile", () => {
    render({ phone_number: "+44 20 7946 0000" });
    expect(screen.getByDisplayValue("Ada")).toBeTruthy();
    expect(screen.getByDisplayValue("Lovelace")).toBeTruthy();
    expect(screen.getByDisplayValue("+44 20 7946 0000")).toBeTruthy();
    expect(screen.getByDisplayValue("Analyst")).toBeTruthy();
    expect(screen.getByDisplayValue("Analytical Engines")).toBeTruthy();
    expect(screen.getByDisplayValue("London")).toBeTruthy();
    expect(screen.getByDisplayValue("GB")).toBeTruthy();
  });

  it("copes with a user that has no profile", () => {
    render({ profile: undefined, phone_number: undefined });
    expect(screen.getByText("Save changes")).toBeTruthy();
  });
});

describe("saving the profile", () => {
  it("sends the edited form and refreshes the user", async () => {
    userApi.updateMyProfile.mockResolvedValue(sampleUser);
    render();

    fireEvent.changeText(screen.getByDisplayValue("Analyst"), "Mathematician");
    fireEvent.press(screen.getByText("Save changes"));

    await waitFor(() =>
      expect(userApi.updateMyProfile).toHaveBeenCalledWith({
        first_name: "Ada",
        last_name: "Lovelace",
        phone_number: "",
        occupation: "Mathematician",
        employer: "Analytical Engines",
        country_of_residence: "GB",
        city: "London",
      }),
    );
    await waitFor(() =>
      expect(alertSpy).toHaveBeenCalledWith(
        "Saved",
        "Your profile has been updated.",
      ),
    );
    expect(authApi.me).toHaveBeenCalled();
  });

  it("reports save failures", async () => {
    userApi.updateMyProfile.mockRejectedValue(new Error("Validation failed"));
    render();
    fireEvent.press(screen.getByText("Save changes"));
    await waitFor(() =>
      expect(alertSpy).toHaveBeenCalledWith(
        "Couldn't save",
        "Validation failed",
      ),
    );
  });
});

describe("security tab", () => {
  const openSecurity = () => fireEvent.press(screen.getByText("Security"));

  it("switches tabs", () => {
    render();
    openSecurity();
    expect(screen.getByText("Current password")).toBeTruthy();
    expect(screen.queryByText("Save changes")).toBeNull();
    fireEvent.press(screen.getByText("Profile"));
    expect(screen.getByText("Save changes")).toBeTruthy();
  });

  it("shows a verified tick for verified emails", () => {
    render();
    openSecurity();
    expect(screen.getByText("checkmark-circle")).toBeTruthy();
    expect(screen.queryByText("Verify")).toBeNull();
  });

  it("offers email verification when the email is unverified", () => {
    authApi.verifyEmail.mockResolvedValue({});
    render({ is_email_verified: false });
    openSecurity();
    fireEvent.press(screen.getByText("Verify"));
    expect(authApi.verifyEmail).toHaveBeenCalledTimes(1);
  });

  it("swallows verification errors instead of crashing", async () => {
    authApi.verifyEmail.mockRejectedValue(new Error("rate limited"));
    render({ is_email_verified: false });
    openSecurity();
    await act(async () => {
      fireEvent.press(screen.getByText("Verify"));
    });
    expect(screen.getByText("Verify")).toBeTruthy();
  });

  const fillPasswords = (current, next, confirm) => {
    const inputs = screen.UNSAFE_getAllByType(
      require("react-native").TextInput,
    );
    fireEvent.changeText(inputs[0], current);
    fireEvent.changeText(inputs[1], next);
    fireEvent.changeText(inputs[2], confirm);
    return inputs;
  };

  it("blocks mismatching new passwords", () => {
    render();
    openSecurity();
    fillPasswords("old", "New1!pass", "Other1!pass");
    fireEvent.press(screen.getByText("Update password"));
    expect(alertSpy).toHaveBeenCalledWith(
      "Passwords don't match",
      "Double-check your new password.",
    );
    expect(authApi.changePassword).not.toHaveBeenCalled();
  });

  it("changes the password and clears the fields", async () => {
    authApi.changePassword.mockResolvedValue({});
    render();
    openSecurity();
    fillPasswords("old", "New1!pass", "New1!pass");
    fireEvent.press(screen.getByText("Update password"));

    await waitFor(() =>
      expect(authApi.changePassword).toHaveBeenCalledWith("old", "New1!pass"),
    );
    await waitFor(() =>
      expect(alertSpy).toHaveBeenCalledWith("Password updated"),
    );
    const inputs = screen.UNSAFE_getAllByType(
      require("react-native").TextInput,
    );
    inputs.forEach((i) => expect(i.props.value).toBe(""));
  });

  it("reports password change failures and keeps the input", async () => {
    authApi.changePassword.mockRejectedValue(
      new Error("Wrong current password"),
    );
    render();
    openSecurity();
    fillPasswords("bad", "New1!pass", "New1!pass");
    fireEvent.press(screen.getByText("Update password"));
    await waitFor(() =>
      expect(alertSpy).toHaveBeenCalledWith(
        "Couldn't update password",
        "Wrong current password",
      ),
    );
  });
});

describe("signing out", () => {
  const pressAlert = async (label) => {
    const buttons = alertSpy.mock.calls[alertSpy.mock.calls.length - 1][2];
    await act(async () => {
      await buttons.find((b) => b.text === label).onPress?.();
    });
  };

  it("asks for confirmation", () => {
    render();
    fireEvent.press(screen.getByText("Sign out"));
    expect(alertSpy).toHaveBeenCalledWith(
      "Sign out",
      "Are you sure you want to sign out?",
      expect.any(Array),
    );
    expect(authApi.logout).not.toHaveBeenCalled();
  });

  it("logs out and clears the user in the store", async () => {
    authApi.logout.mockResolvedValue();
    const { store } = render();
    fireEvent.press(screen.getByText("Sign out"));
    await pressAlert("Sign out");
    expect(authApi.logout).toHaveBeenCalled();
    await waitFor(() => expect(store.getState().auth.user).toBeNull());
  });

  it("stays signed in when cancelled", async () => {
    const { store } = render();
    fireEvent.press(screen.getByText("Sign out"));
    await pressAlert("Cancel");
    expect(authApi.logout).not.toHaveBeenCalled();
    expect(store.getState().auth.user).not.toBeNull();
  });
});
