import React from "react";
import { Text } from "react-native";
import { fireEvent, render, screen } from "@testing-library/react-native";
import EmptyState from "../../components/EmptyState";
import ErrorMessage from "../../components/ErrorMessage";
import LoadingSpinner from "../../components/LoadingSpinner";
import LoadingScreen from "../../screens/LoadingScreen";

describe("EmptyState", () => {
  it("renders sensible defaults", () => {
    render(<EmptyState />);
    expect(screen.getByText("Nothing here yet")).toBeTruthy();
    expect(screen.getByText("There's nothing to show right now.")).toBeTruthy();
    expect(screen.getByText("folder-open-outline")).toBeTruthy();
  });

  it("renders custom copy, icon and action", () => {
    render(
      <EmptyState
        icon="leaf-outline"
        title="No projects"
        message="Try again later"
        action={<Text>Do something</Text>}
      />,
    );
    expect(screen.getByText("No projects")).toBeTruthy();
    expect(screen.getByText("Try again later")).toBeTruthy();
    expect(screen.getByText("leaf-outline")).toBeTruthy();
    expect(screen.getByText("Do something")).toBeTruthy();
  });
});

describe("ErrorMessage", () => {
  it("shows the default message and no retry button without onRetry", () => {
    render(<ErrorMessage />);
    expect(screen.getByText("Something went wrong.")).toBeTruthy();
    expect(screen.queryByText("Try again")).toBeNull();
  });

  it("shows a custom message", () => {
    render(<ErrorMessage message="Could not load" />);
    expect(screen.getByText("Could not load")).toBeTruthy();
  });

  it("calls onRetry when the retry button is pressed", () => {
    const onRetry = jest.fn();
    render(<ErrorMessage message="Oops" onRetry={onRetry} />);
    fireEvent.press(screen.getByText("Try again"));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});

describe("LoadingSpinner", () => {
  it("shows the default message", () => {
    render(<LoadingSpinner />);
    expect(screen.getByText("Loading…")).toBeTruthy();
  });

  it("hides the message when it is empty", () => {
    render(<LoadingSpinner message="" />);
    expect(screen.queryByText("Loading…")).toBeNull();
  });

  it("supports inline (non full-screen) layout", () => {
    render(<LoadingSpinner message="Hold on" fullScreen={false} />);
    expect(screen.getByText("Hold on")).toBeTruthy();
  });
});

describe("LoadingScreen", () => {
  it("shows the branded default message", () => {
    render(<LoadingScreen />);
    expect(screen.getByText("Loading CarbonXchange…")).toBeTruthy();
  });

  it("accepts a custom message", () => {
    render(<LoadingScreen message="Booting" />);
    expect(screen.getByText("Booting")).toBeTruthy();
  });
});
