import { render, renderHook, screen, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ThemeProvider, useTheme } from "@/components/theme-provider";
import { ThemeToggle } from "@/components/ThemeToggle";

type Listener = () => void;

function mockMatchMedia(initialDark: boolean) {
  const state = { dark: initialDark };
  const listeners = new Set<Listener>();
  window.matchMedia = vi.fn((query: string) => ({
    get matches() {
      return query.includes("dark") ? state.dark : false;
    },
    media: query,
    addEventListener: (_: string, l: Listener) => listeners.add(l),
    removeEventListener: (_: string, l: Listener) => listeners.delete(l),
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
    onchange: null,
  })) as unknown as typeof window.matchMedia;
  return {
    setDark(value: boolean) {
      state.dark = value;
      listeners.forEach((l) => l());
    },
    listenerCount: () => listeners.size,
  };
}

const root = () => document.documentElement;

beforeEach(() => {
  root().classList.remove("light", "dark");
  root().style.colorScheme = "";
});

afterEach(() => {
  vi.restoreAllMocks();
});

const wrapper =
  (
    props: {
      defaultTheme?: "dark" | "light" | "system";
      storageKey?: string;
    } = {},
  ) =>
  ({ children }: { children: ReactNode }) => (
    <ThemeProvider {...props}>{children}</ThemeProvider>
  );

describe("ThemeProvider", () => {
  it("applies an explicit default theme to <html>", () => {
    mockMatchMedia(false);
    renderHook(() => useTheme(), {
      wrapper: wrapper({ defaultTheme: "dark" }),
    });
    expect(root()).toHaveClass("dark");
    expect(root()).not.toHaveClass("light");
    expect(root().style.colorScheme).toBe("dark");
  });

  it.each([
    [true, "dark"],
    [false, "light"],
  ])(
    "follows the OS preference (dark=%s) in system mode",
    (osDark, expected) => {
      mockMatchMedia(osDark);
      renderHook(() => useTheme(), {
        wrapper: wrapper({ defaultTheme: "system" }),
      });
      expect(root()).toHaveClass(expected);
    },
  );

  it("prefers a stored theme over the default", () => {
    mockMatchMedia(false);
    localStorage.setItem("my-key", "dark");
    const { result } = renderHook(() => useTheme(), {
      wrapper: wrapper({ defaultTheme: "light", storageKey: "my-key" }),
    });
    expect(result.current.theme).toBe("dark");
    expect(root()).toHaveClass("dark");
  });

  it("setTheme persists and re-applies the class", () => {
    mockMatchMedia(false);
    const { result } = renderHook(() => useTheme(), {
      wrapper: wrapper({ defaultTheme: "light", storageKey: "k" }),
    });
    act(() => result.current.setTheme("dark"));
    expect(localStorage.getItem("k")).toBe("dark");
    expect(root()).toHaveClass("dark");
    expect(root()).not.toHaveClass("light");
  });

  it("tracks live OS changes while in system mode", () => {
    const media = mockMatchMedia(false);
    renderHook(() => useTheme(), {
      wrapper: wrapper({ defaultTheme: "system" }),
    });
    expect(root()).toHaveClass("light");
    act(() => media.setDark(true));
    expect(root()).toHaveClass("dark");
    expect(root().style.colorScheme).toBe("dark");
  });

  it("ignores OS changes under an explicit theme and cleans up listeners", () => {
    const media = mockMatchMedia(false);
    const { result, unmount } = renderHook(() => useTheme(), {
      wrapper: wrapper({ defaultTheme: "system", storageKey: "k2" }),
    });
    expect(media.listenerCount()).toBe(1);
    act(() => result.current.setTheme("light"));
    expect(media.listenerCount()).toBe(0);
    act(() => media.setDark(true));
    expect(root()).toHaveClass("light");
    unmount();
    expect(media.listenerCount()).toBe(0);
  });
});

describe("ThemeToggle", () => {
  it("switches from light to dark", async () => {
    mockMatchMedia(false);
    render(
      <ThemeProvider defaultTheme="light" storageKey="t1">
        <ThemeToggle />
      </ThemeProvider>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Toggle theme" }));
    expect(root()).toHaveClass("dark");
    expect(localStorage.getItem("t1")).toBe("dark");
  });

  it("switches from dark to light", async () => {
    mockMatchMedia(false);
    render(
      <ThemeProvider defaultTheme="dark" storageKey="t2">
        <ThemeToggle />
      </ThemeProvider>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Toggle theme" }));
    expect(root()).toHaveClass("light");
  });

  it("treats system+dark OS as dark and toggles to light", async () => {
    mockMatchMedia(true);
    render(
      <ThemeProvider defaultTheme="system" storageKey="t3">
        <ThemeToggle />
      </ThemeProvider>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Toggle theme" }));
    expect(localStorage.getItem("t3")).toBe("light");
    expect(root()).toHaveClass("light");
  });
});
