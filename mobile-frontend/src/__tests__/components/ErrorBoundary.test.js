import React from "react";
import { Text } from "react-native";
import { fireEvent, render, screen } from "@testing-library/react-native";
import ErrorBoundary from "../../components/ErrorBoundary";

let shouldThrow = true;
const Bomb = () => {
  if (shouldThrow) throw new Error("kaboom");
  return <Text>safe content</Text>;
};

describe("ErrorBoundary", () => {
  beforeEach(() => {
    shouldThrow = true;
    // React logs caught errors; keep the output clean.
    jest.spyOn(console, "error").mockImplementation(() => {});
  });

  it("renders children when nothing throws", () => {
    shouldThrow = false;
    render(
      <ErrorBoundary>
        <Bomb />
      </ErrorBoundary>,
    );
    expect(screen.getByText("safe content")).toBeTruthy();
  });

  it("shows the fallback UI when a child throws", () => {
    render(
      <ErrorBoundary>
        <Bomb />
      </ErrorBoundary>,
    );
    expect(screen.getByText("Something went wrong")).toBeTruthy();
    expect(screen.getByText("Try again")).toBeTruthy();
    expect(screen.queryByText("safe content")).toBeNull();
  });

  it("logs the error", () => {
    render(
      <ErrorBoundary>
        <Bomb />
      </ErrorBoundary>,
    );
    expect(console.error).toHaveBeenCalledWith(
      "ErrorBoundary:",
      expect.any(Error),
      expect.anything(),
    );
  });

  it("recovers when 'Try again' is pressed and the child no longer throws", () => {
    render(
      <ErrorBoundary>
        <Bomb />
      </ErrorBoundary>,
    );
    shouldThrow = false;
    fireEvent.press(screen.getByText("Try again"));
    expect(screen.getByText("safe content")).toBeTruthy();
  });
});
