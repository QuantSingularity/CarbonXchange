import React from "react";
import { Linking } from "react-native";
import { fireEvent, render, screen } from "@testing-library/react-native";
import StatCard from "../../components/StatCard";
import StatusBadge from "../../components/StatusBadge";
import ScreenHeader from "../../components/ScreenHeader";
import OnChainBadge from "../../components/OnChainBadge";
import theme from "../../styles/theme";

describe("StatCard", () => {
  it("renders label and value", () => {
    render(<StatCard label="Portfolio value" value="$1,000.00" />);
    expect(screen.getByText("Portfolio value")).toBeTruthy();
    expect(screen.getByText("$1,000.00")).toBeTruthy();
  });

  it("omits the hint when none is given", () => {
    render(<StatCard label="L" value="V" />);
    expect(screen.queryByText("hint text")).toBeNull();
  });

  it.each([
    ["gain", theme.colors.gain],
    ["loss", theme.colors.loss],
    ["neutral", theme.colors.textSecondary],
    [undefined, theme.colors.textSecondary],
  ])("colours the hint for tone %p", (tone, color) => {
    render(<StatCard label="L" value="V" hint="hint text" tone={tone} />);
    expect(screen.getByText("hint text")).toHaveStyle({ color });
  });
});

describe("StatusBadge", () => {
  it("humanizes the status", () => {
    render(<StatusBadge status="partially_filled" />);
    expect(screen.getByText("Partially Filled")).toBeTruthy();
  });

  it("renders a dash for a missing status", () => {
    render(<StatusBadge status={null} />);
    expect(screen.getByText("-")).toBeTruthy();
  });

  it.each([
    ["active", theme.colors.gain],
    ["APPROVED", theme.colors.gain],
    ["filled", theme.colors.gain],
    ["pending", theme.colors.warning],
    ["open", theme.colors.warning],
    ["under_review", theme.colors.warning],
    ["rejected", theme.colors.loss],
    ["cancelled", theme.colors.loss],
    ["locked", theme.colors.loss],
    ["something_else", theme.colors.textSecondary],
  ])("uses the right colour for %s", (status, color) => {
    render(<StatusBadge status={status} />);
    const label = screen.getByText(
      status
        .toLowerCase()
        .split("_")
        .map((w) => w[0].toUpperCase() + w.slice(1))
        .join(" "),
    );
    expect(label).toHaveStyle({ color });
  });
});

describe("ScreenHeader", () => {
  it("renders the title only by default", () => {
    render(<ScreenHeader title="Overview" />);
    expect(screen.getByText("Overview")).toBeTruthy();
  });

  it("renders eyebrow, description and right slot when provided", () => {
    render(
      <ScreenHeader
        eyebrow="Trading"
        title="Orders"
        description="All your orders"
        right={<ScreenHeader title="right-slot" />}
      />,
    );
    expect(screen.getByText("Trading")).toBeTruthy();
    expect(screen.getByText("All your orders")).toBeTruthy();
    expect(screen.getByText("right-slot")).toBeTruthy();
  });
});

describe("OnChainBadge", () => {
  const hash = "0x1234567890abcdef1234567890abcdef12345678";
  let openURL;

  beforeEach(() => {
    openURL = jest.spyOn(Linking, "openURL").mockResolvedValue(true);
  });

  afterEach(() => {
    openURL.mockRestore();
  });

  it("shows a neutral badge for non-tokenized credits", () => {
    render(<OnChainBadge isTokenized={false} txHash={hash} />);
    expect(screen.getByText("Not yet on-chain")).toBeTruthy();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("shows a verified badge without a link when there is no tx hash", () => {
    render(<OnChainBadge isTokenized />);
    expect(screen.getByText("Verified on-chain")).toBeTruthy();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("links to the block explorer when a tx hash exists", () => {
    render(<OnChainBadge isTokenized txHash={hash} />);
    const link = screen.getByRole("link");
    expect(link.props.accessibilityLabel).toBe(
      "View transaction 0x123456...5678 on the block explorer",
    );
    fireEvent.press(link);
    expect(openURL).toHaveBeenCalledWith(`https://polygonscan.com/tx/${hash}`);
  });
});
