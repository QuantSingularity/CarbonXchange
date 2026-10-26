import { Route } from "react-router-dom";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import Login from "@/pages/Login";
import { useAuth } from "@/contexts/AuthContext";
import { renderWithRouter, sampleUser } from "@/test/utils";

vi.mock("@/contexts/AuthContext", () => ({ useAuth: vi.fn() }));

const login = vi.fn();
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(useAuth).mockReturnValue({ login } as unknown as ReturnType<
    typeof useAuth
  >);
});

const submit = async (email = "ada@example.com", password = "Secret123!") => {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText("Email"), email);
  await user.type(screen.getByLabelText("Password"), password);
  await user.click(screen.getByRole("button", { name: /sign in/i }));
};

describe("Login page", () => {
  it("renders the form", () => {
    renderWithRouter(<Login />);
    expect(
      screen.getByRole("heading", { name: "Welcome back" }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toHaveAttribute("type", "email");
    expect(screen.getByLabelText("Password")).toHaveAttribute(
      "type",
      "password",
    );
    expect(screen.getByLabelText("Email")).toBeRequired();
  });

  it("links to registration", () => {
    renderWithRouter(<Login />);
    expect(screen.getByRole("link", { name: "Open one now" })).toHaveAttribute(
      "href",
      "/register",
    );
  });

  it("signs in and goes to the dashboard by default", async () => {
    login.mockResolvedValue(sampleUser);
    renderWithRouter(<Login />, {
      route: "/login",
      path: "/login",
      extraRoutes: <Route path="/dashboard" element={<p>dashboard</p>} />,
    });
    await submit();
    expect(login).toHaveBeenCalledWith("ada@example.com", "Secret123!");
    expect(await screen.findByText("dashboard")).toBeInTheDocument();
  });

  it("returns the user to the page they originally requested", async () => {
    login.mockResolvedValue(sampleUser);
    const { MemoryRouter, Routes } = await import("react-router-dom");
    const { render } = await import("@testing-library/react");
    render(
      <MemoryRouter
        initialEntries={[
          { pathname: "/login", state: { from: { pathname: "/orders" } } },
        ]}
      >
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/orders" element={<p>orders page</p>} />
        </Routes>
      </MemoryRouter>,
    );
    await submit();
    expect(await screen.findByText("orders page")).toBeInTheDocument();
  });

  it("shows the server error and stays on the page", async () => {
    login.mockRejectedValue(new Error("Invalid credentials"));
    renderWithRouter(<Login />, { route: "/login", path: "/login" });
    await submit("a@b.co", "wrong");
    expect(await screen.findByText("Invalid credentials")).toBeInTheDocument();
    expect(screen.getByTestId("location")).toHaveTextContent("/login");
    expect(screen.getByRole("button", { name: /sign in/i })).toBeEnabled();
  });

  it("disables the button while the request is in flight", async () => {
    let resolve!: (u: typeof sampleUser) => void;
    login.mockReturnValue(new Promise((r) => (resolve = r)));
    renderWithRouter(<Login />, {
      route: "/login",
      path: "/login",
      extraRoutes: <Route path="/dashboard" element={<p>dashboard</p>} />,
    });
    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "a@b.co" },
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "pw" },
    });
    fireEvent.submit(screen.getByLabelText("Email").closest("form")!);
    await waitFor(() => expect(screen.getByRole("button")).toBeDisabled());
    resolve(sampleUser);
    expect(await screen.findByText("dashboard")).toBeInTheDocument();
  });

  it("clears a previous error on resubmit", async () => {
    login.mockRejectedValueOnce(new Error("Nope"));
    login.mockReturnValueOnce(new Promise(() => {}));
    renderWithRouter(<Login />, { route: "/login", path: "/login" });
    await submit();
    await screen.findByText("Nope");
    fireEvent.submit(screen.getByLabelText("Email").closest("form")!);
    await waitFor(() =>
      expect(screen.queryByText("Nope")).not.toBeInTheDocument(),
    );
  });
});
