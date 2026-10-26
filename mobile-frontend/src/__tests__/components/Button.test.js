import React from "react";
import { Text } from "react-native";
import { fireEvent, render, screen } from "@testing-library/react-native";
import Button from "../../components/Button";
import theme from "../../styles/theme";

describe("Button", () => {
  it("renders its title and fires onPress", () => {
    const onPress = jest.fn();
    render(<Button title="Save" onPress={onPress} />);
    fireEvent.press(screen.getByText("Save"));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("does not fire onPress when disabled", () => {
    const onPress = jest.fn();
    render(<Button title="Save" onPress={onPress} disabled />);
    fireEvent.press(screen.getByText("Save"));
    expect(onPress).not.toHaveBeenCalled();
  });

  it("shows a spinner instead of the title while loading and blocks presses", () => {
    const onPress = jest.fn();
    render(<Button title="Save" onPress={onPress} loading />);
    expect(screen.queryByText("Save")).toBeNull();
    fireEvent.press(screen.root);
    expect(onPress).not.toHaveBeenCalled();
  });

  it("renders an optional icon next to the title", () => {
    render(<Button title="Go" icon={<Text>ICON</Text>} />);
    expect(screen.getByText("ICON")).toBeTruthy();
    expect(screen.getByText("Go")).toBeTruthy();
  });

  it.each([
    ["primary", theme.colors.primaryForeground],
    ["danger", theme.colors.primaryForeground],
    ["secondary", theme.colors.text],
    ["outline", theme.colors.primary],
    ["ghost", theme.colors.primary],
  ])("applies the %s text colour", (variant, color) => {
    render(<Button title="Label" variant={variant} />);
    expect(screen.getByText("Label")).toHaveStyle({ color });
  });

  it("uses the danger background for destructive actions", () => {
    render(<Button title="Delete" variant="danger" />);
    expect(screen.root).toHaveStyle({
      backgroundColor: theme.colors.loss,
    });
  });

  it("merges custom styles", () => {
    render(<Button title="X" style={{ marginTop: 99 }} />);
    expect(screen.root).toHaveStyle({ marginTop: 99 });
  });
});
