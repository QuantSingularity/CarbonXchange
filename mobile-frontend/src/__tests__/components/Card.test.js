import React from "react";
import { Text } from "react-native";
import { render, screen } from "@testing-library/react-native";
import Card from "../../components/Card";
import theme from "../../styles/theme";

describe("Card", () => {
  it("renders children", () => {
    render(
      <Card>
        <Text>inside</Text>
      </Card>,
    );
    expect(screen.getByText("inside")).toBeTruthy();
  });

  it("uses the themed padding by default", () => {
    render(
      <Card>
        <Text>x</Text>
      </Card>,
    );
    expect(screen.root).toHaveStyle({ padding: theme.spacing.md });
  });

  it("removes padding with noPadding", () => {
    render(
      <Card noPadding>
        <Text>x</Text>
      </Card>,
    );
    expect(screen.root).toHaveStyle({ padding: 0 });
  });

  it("lets callers override styles", () => {
    render(
      <Card style={{ marginBottom: 7 }}>
        <Text>x</Text>
      </Card>,
    );
    expect(screen.root).toHaveStyle({ marginBottom: 7 });
  });
});
