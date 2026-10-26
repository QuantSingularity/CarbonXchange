import React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import App from "../../App";

jest.mock(
  "react-native-safe-area-context",
  () => require("react-native-safe-area-context/jest/mock").default,
);

jest.mock("expo-status-bar", () => ({ StatusBar: () => null }));

let mockShouldThrow = false;
jest.mock("../navigation/RootNavigator", () => {
  const { Text: MockText } = require("react-native");
  return function MockRootNavigator() {
    if (mockShouldThrow) throw new Error("navigator exploded");
    return <MockText>RootNavigator</MockText>;
  };
});

beforeEach(() => {
  mockShouldThrow = false;
});

describe("App", () => {
  it("renders the navigator inside the providers", () => {
    render(<App />);
    expect(screen.getByText("RootNavigator")).toBeTruthy();
  });

  it("falls back to the error boundary if the navigator throws", () => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    mockShouldThrow = true;
    render(<App />);
    expect(screen.getByText("Something went wrong")).toBeTruthy();
    expect(screen.queryByText("RootNavigator")).toBeNull();
  });

  it("recovers from the fallback once the navigator stops throwing", () => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    mockShouldThrow = true;
    render(<App />);
    mockShouldThrow = false;
    fireEvent.press(screen.getByText("Try again"));
    expect(screen.getByText("RootNavigator")).toBeTruthy();
  });
});
