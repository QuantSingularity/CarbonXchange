import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import Profile from "@/pages/Profile";
import { useAuth } from "@/contexts/AuthContext";
import { authApi, userApi } from "@/services/api";
import { renderWithRouter, sampleUser } from "@/test/utils";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: vi.fn() }));
vi.mock("@/services/api", async (orig) => ({
  ...(await orig<typeof import("@/services/api")>()),
  authApi: { changePassword: vi.fn(), verifyEmail: vi.fn() },
  userApi: { updateMyProfile: vi.fn() },
}));

const refreshUser = vi.fn();

const user = {
  ...sampleUser,
  phone_number: "+44 20 7946 0000",
  profile: {
    middle_name: "Augusta",
    nationality: "British",
    occupation: "Analyst",
    employer: "Analytical Engines",
    country_of_residence: "GB",
    address: {
      line_1: "12 St James's Sq",
      city: "London",
      postal_code: "SW1Y 4JH",
      country: "GB",
    },
    company: { name: "Lovelace Ltd" },
    source_of_funds: "Salary",
    trading: { experience: "advanced", risk_tolerance: "moderate" },
  },
};

const mockAuth = (u: object = user) =>
  vi
    .mocked(useAuth)
    .mockReturnValue({ user: u, refreshUser } as unknown as ReturnType<
      typeof useAuth
    >);

beforeEach(() => {
  vi.resetAllMocks();
  mockAuth();
  refreshUser.mockResolvedValue(undefined);
});

describe("Profile page: header", () => {
  it("shows identity, role and verification badges", () => {
    renderWithRouter(<Profile />);
    expect(screen.getByText("Ada Lovelace")).toBeInTheDocument();
    expect(screen.getByText("AL")).toBeInTheDocument();
    expect(screen.getByText("Individual")).toBeInTheDocument();
    expect(screen.getByText("KYC verified")).toBeInTheDocument();
    expect(screen.queryByText("Email unverified")).not.toBeInTheDocument();
  });

  it("flags pending KYC and unverified email", () => {
    mockAuth({ ...user, is_kyc_approved: false, is_email_verified: false });
    renderWithRouter(<Profile />);
    expect(screen.getByText("KYC pending")).toBeInTheDocument();
    expect(screen.getByText("Email unverified")).toBeInTheDocument();
  });
});

describe("Profile page: profile form", () => {
  it("pre-fills from the user and nested profile", () => {
    renderWithRouter(<Profile />);
    [
      "Ada",
      "Lovelace",
      "+44 20 7946 0000",
      "Augusta",
      "British",
      "Analyst",
      "Analytical Engines",
      "Lovelace Ltd",
      "London",
      "SW1Y 4JH",
      "Salary",
    ].forEach((v) => expect(screen.getByDisplayValue(v)).toBeInTheDocument());
  });

  it("copes with a user that has no profile yet", () => {
    mockAuth({ ...sampleUser });
    renderWithRouter(<Profile />);
    expect(screen.getByRole("button", { name: /save/i })).toBeInTheDocument();
  });

  it("saves edits, refreshes the user and confirms", async () => {
    vi.mocked(userApi.updateMyProfile).mockResolvedValue(user as never);
    renderWithRouter(<Profile />);

    fireEvent.change(screen.getByDisplayValue("Analyst"), {
      target: { value: "Mathematician" },
    });
    await userEvent.click(screen.getByRole("button", { name: /save/i }));

    await waitFor(() =>
      expect(userApi.updateMyProfile).toHaveBeenCalledTimes(1),
    );
    expect(vi.mocked(userApi.updateMyProfile).mock.calls[0][0]).toMatchObject({
      first_name: "Ada",
      last_name: "Lovelace",
      occupation: "Mathematician",
      city: "London",
      company_name: "Lovelace Ltd",
      trading_experience: "advanced",
      risk_tolerance: "moderate",
    });
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Profile updated."),
    );
    expect(refreshUser).toHaveBeenCalled();
  });

  it("reports save failures without refreshing", async () => {
    vi.mocked(userApi.updateMyProfile).mockRejectedValue(
      new Error("Validation failed"),
    );
    renderWithRouter(<Profile />);
    await userEvent.click(screen.getByRole("button", { name: /save/i }));
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Validation failed"),
    );
    expect(refreshUser).not.toHaveBeenCalled();
  });

  it("lets the user change trading experience", async () => {
    vi.mocked(userApi.updateMyProfile).mockResolvedValue(user as never);
    renderWithRouter(<Profile />);
    await userEvent.click(screen.getAllByRole("combobox")[0]);
    await userEvent.click(
      await screen.findByRole("option", { name: "Beginner" }),
    );
    await userEvent.click(screen.getByRole("button", { name: /save/i }));
    await waitFor(() => expect(userApi.updateMyProfile).toHaveBeenCalled());
    expect(vi.mocked(userApi.updateMyProfile).mock.calls[0][0]).toMatchObject({
      trading_experience: "beginner",
    });
  });
});

describe("Profile page: security", () => {
  const openSecurity = async () =>
    userEvent.click(screen.getByRole("tab", { name: "Security" }));

  it("confirms a verified email", async () => {
    renderWithRouter(<Profile />);
    await openSecurity();
    expect(
      await screen.findByText("Your email is verified."),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /send verification/i }),
    ).not.toBeInTheDocument();
  });

  it("sends a verification email and refreshes", async () => {
    mockAuth({ ...user, is_email_verified: false });
    vi.mocked(authApi.verifyEmail).mockResolvedValue({ message: "sent" });
    renderWithRouter(<Profile />);
    await openSecurity();
    await userEvent.click(
      await screen.findByRole("button", { name: /send verification email/i }),
    );
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Verification email sent."),
    );
    expect(refreshUser).toHaveBeenCalled();
  });

  it("reports verification failures", async () => {
    mockAuth({ ...user, is_email_verified: false });
    vi.mocked(authApi.verifyEmail).mockRejectedValue(new Error("Rate limited"));
    renderWithRouter(<Profile />);
    await openSecurity();
    await userEvent.click(
      await screen.findByRole("button", { name: /send verification email/i }),
    );
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Rate limited"),
    );
  });

  const passwordInputs = () => {
    const inputs = document.querySelectorAll<HTMLInputElement>(
      'input[type="password"]',
    );
    expect(inputs).toHaveLength(3);
    return inputs;
  };
  const fillPasswords = (cur: string, next: string, confirm: string) => {
    const [a, b, c] = passwordInputs();
    fireEvent.change(a, { target: { value: cur } });
    fireEvent.change(b, { target: { value: next } });
    fireEvent.change(c, { target: { value: confirm } });
  };

  it("blocks mismatching new passwords", async () => {
    renderWithRouter(<Profile />);
    await openSecurity();
    fillPasswords("old", "New1!pass", "Other1!pass");
    await userEvent.click(
      screen.getByRole("button", { name: "Update password" }),
    );
    expect(toast.error).toHaveBeenCalledWith("New passwords don't match.");
    expect(authApi.changePassword).not.toHaveBeenCalled();
  });

  it("changes the password and clears the fields", async () => {
    vi.mocked(authApi.changePassword).mockResolvedValue({ message: "ok" });
    renderWithRouter(<Profile />);
    await openSecurity();
    fillPasswords("old", "New1!pass", "New1!pass");
    await userEvent.click(
      screen.getByRole("button", { name: "Update password" }),
    );
    await waitFor(() =>
      expect(authApi.changePassword).toHaveBeenCalledWith("old", "New1!pass"),
    );
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Password updated."),
    );
    passwordInputs().forEach((i) => expect(i).toHaveValue(""));
  });

  it("reports password change failures and keeps the input", async () => {
    vi.mocked(authApi.changePassword).mockRejectedValue(
      new Error("Wrong current password"),
    );
    renderWithRouter(<Profile />);
    await openSecurity();
    fillPasswords("bad", "New1!pass", "New1!pass");
    await userEvent.click(
      screen.getByRole("button", { name: "Update password" }),
    );
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Wrong current password"),
    );
    expect(passwordInputs()[0]).toHaveValue("bad");
  });
});
