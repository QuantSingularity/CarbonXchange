import { Route } from "react-router-dom";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import Register from "@/pages/Register";
import { useAuth } from "@/contexts/AuthContext";
import { renderWithRouter, sampleUser } from "@/test/utils";

vi.mock("@/contexts/AuthContext", () => ({ useAuth: vi.fn() }));

const register = vi.fn();
const STRONG = "Str0ng!Pass";

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(useAuth).mockReturnValue({ register } as unknown as ReturnType<
    typeof useAuth
  >);
});

const type = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

function fill({
  password = STRONG,
  confirm,
}: { password?: string; confirm?: string } = {}) {
  type("First name", "Ada");
  type("Last name", "Lovelace");
  type("Email", "ada@example.com");
  type("Password", password);
  type("Confirm password", confirm ?? password);
}

const submit = () =>
  fireEvent.click(screen.getByRole("button", { name: /create account/i }));

const mount = () =>
  renderWithRouter(<Register />, {
    route: "/register",
    path: "/register",
    extraRoutes: <Route path="/dashboard" element={<p>dashboard</p>} />,
  });

describe("Register page", () => {
  it("defaults to an individual account (no company field)", () => {
    mount();
    expect(screen.queryByLabelText(/company/i)).not.toBeInTheDocument();
  });

  it("shows a company field for corporate accounts", () => {
    mount();
    fireEvent.click(screen.getByRole("button", { name: "corporate" }));
    expect(screen.getByLabelText(/company/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "individual" }));
    expect(screen.queryByLabelText(/company/i)).not.toBeInTheDocument();
  });

  it("lists the password requirements", () => {
    mount();
    [
      "At least 8 characters",
      "One uppercase letter",
      "One lowercase letter",
      "One number",
      "One special character",
    ].forEach((rule) => expect(screen.getByText(rule)).toBeInTheDocument());
  });

  it("rejects mismatching passwords", () => {
    mount();
    fill({ confirm: "different" });
    submit();
    expect(screen.getByText("Passwords don't match.")).toBeInTheDocument();
    expect(register).not.toHaveBeenCalled();
  });

  it.each([
    ["too short", "Ab1!"],
    ["no uppercase", "lowercase1!"],
    ["no lowercase", "UPPERCASE1!"],
    ["no digit", "NoDigits!!"],
    ["no special character", "NoSpecial11"],
  ])("rejects a weak password (%s)", (_l, pw) => {
    mount();
    fill({ password: pw });
    submit();
    expect(
      screen.getByText("Your password doesn't meet the requirements below."),
    ).toBeInTheDocument();
    expect(register).not.toHaveBeenCalled();
  });

  it("registers an individual without a company name and redirects", async () => {
    register.mockResolvedValue(sampleUser);
    mount();
    fill();
    submit();
    await waitFor(() => expect(register).toHaveBeenCalledTimes(1));
    expect(register).toHaveBeenCalledWith({
      email: "ada@example.com",
      password: STRONG,
      first_name: "Ada",
      last_name: "Lovelace",
      phone_number: undefined,
      company_name: undefined,
    });
    expect(await screen.findByText("dashboard")).toBeInTheDocument();
  });

  it("sends the company name for corporate accounts", async () => {
    register.mockResolvedValue(sampleUser);
    mount();
    fireEvent.click(screen.getByRole("button", { name: "corporate" }));
    type(/company/i, "Acme");
    fill();
    submit();
    await waitFor(() => expect(register).toHaveBeenCalled());
    expect(register.mock.calls[0][0].company_name).toBe("Acme");
  });

  it("does not send a stale company name after switching back to individual", async () => {
    register.mockResolvedValue(sampleUser);
    mount();
    fireEvent.click(screen.getByRole("button", { name: "corporate" }));
    type(/company/i, "Acme");
    fireEvent.click(screen.getByRole("button", { name: "individual" }));
    fill();
    submit();
    await waitFor(() => expect(register).toHaveBeenCalled());
    expect(register.mock.calls[0][0].company_name).toBeUndefined();
  });

  it("shows the server error", async () => {
    register.mockRejectedValue(new Error("Email already registered"));
    mount();
    fill();
    submit();
    expect(
      await screen.findByText("Email already registered"),
    ).toBeInTheDocument();
    expect(screen.getByTestId("location")).toHaveTextContent("/register");
  });
});
