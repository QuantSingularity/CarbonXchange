import { fireEvent, render, screen } from "@testing-library/react";
import { Wallet } from "lucide-react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { Logo } from "@/components/Logo";
import { PageHeader } from "@/components/PageHeader";
import { StatCard } from "@/components/StatCard";
import {
  EmptyState,
  ErrorState,
  OnChainBadge,
  StatusBadge,
} from "@/components/StatusPieces";
import { AuthAside } from "@/components/AuthAside";
import NotFound from "@/pages/NotFound";

describe("StatCard", () => {
  it("renders label and value", () => {
    render(<StatCard label="Portfolio" value="$1,000.00" />);
    expect(screen.getByText("Portfolio")).toBeInTheDocument();
    expect(screen.getByText("$1,000.00")).toBeInTheDocument();
  });

  it("renders optional hint, trend and icon", () => {
    const { container } = render(
      <StatCard label="L" value="V" hint="a hint" trend="+5%" icon={Wallet} />,
    );
    expect(screen.getByText("a hint")).toBeInTheDocument();
    expect(screen.getByText("+5%")).toBeInTheDocument();
    expect(container.querySelector("svg")).toBeInTheDocument();
  });

  it.each([
    ["gain", "text-gain"],
    ["loss", "text-loss"],
    ["neutral", "text-muted-foreground"],
  ] as const)("colours the trend for tone %s", (tone, cls) => {
    render(<StatCard label="L" value="V" trend="trend" tone={tone} />);
    expect(screen.getByText("trend")).toHaveClass(cls);
  });

  it("omits optional parts when absent", () => {
    const { container } = render(<StatCard label="L" value="V" />);
    expect(container.querySelector("svg")).not.toBeInTheDocument();
  });
});

describe("PageHeader", () => {
  it("renders the title as an h1", () => {
    render(<PageHeader title="Orders" />);
    expect(
      screen.getByRole("heading", { level: 1, name: "Orders" }),
    ).toBeInTheDocument();
  });

  it("renders eyebrow, description and actions", () => {
    render(
      <PageHeader
        eyebrow="Trading"
        title="Orders"
        description="All orders"
        actions={<button>Export</button>}
      />,
    );
    expect(screen.getByText("Trading")).toBeInTheDocument();
    expect(screen.getByText("All orders")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Export" })).toBeInTheDocument();
  });
});

describe("Logo", () => {
  it("shows the wordmark by default", () => {
    render(<Logo />);
    expect(screen.getByText("CarbonXchange")).toBeInTheDocument();
  });

  it("hides the wordmark with markOnly", () => {
    render(<Logo markOnly />);
    expect(screen.queryByText("CarbonXchange")).not.toBeInTheDocument();
  });
});

describe("EmptyState", () => {
  it("renders title, description and action", () => {
    render(
      <EmptyState
        icon={Wallet}
        title="Nothing"
        description="Try later"
        action={<button>Go</button>}
      />,
    );
    expect(screen.getByText("Nothing")).toBeInTheDocument();
    expect(screen.getByText("Try later")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Go" })).toBeInTheDocument();
  });
});

describe("ErrorState", () => {
  it("has a default title and no retry link without a handler", () => {
    render(<ErrorState />);
    expect(screen.getByText("Couldn't load this data")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("calls onRetry", () => {
    const onRetry = vi.fn();
    render(<ErrorState description="Server down" onRetry={onRetry} />);
    expect(screen.getByText("Server down")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});

describe("StatusBadge", () => {
  it("humanizes the status and applies its tone", () => {
    render(<StatusBadge status="partially_filled" />);
    expect(screen.getByText("Partially Filled")).toHaveClass("text-amber-600");
  });

  it("renders a placeholder when there is no status", () => {
    render(<StatusBadge status={null} />);
    expect(screen.getByText("--")).toBeInTheDocument();
  });
});

describe("OnChainBadge", () => {
  const hash = "0x1234567890abcdef1234567890abcdef12345678";

  it("shows a neutral badge when not tokenized", () => {
    render(<OnChainBadge isTokenized={false} txHash={hash} />);
    expect(screen.getByText("Not yet on-chain")).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("shows a verified badge without a link when there is no hash", () => {
    render(<OnChainBadge isTokenized />);
    expect(screen.getByText("Verified on-chain")).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("links to the explorer in a new tab, safely", () => {
    render(<OnChainBadge isTokenized txHash={hash} />);
    const link = screen.getByRole("link");
    expect(link).toHaveAttribute("href", `https://polygonscan.com/tx/${hash}`);
    expect(link).toHaveAttribute("target", "_blank");
    expect(link.getAttribute("rel")).toContain("noopener");
    expect(link).toHaveAttribute(
      "title",
      "View transaction 0x123456...5678 on the block explorer",
    );
  });
});

describe("AuthAside", () => {
  it("renders the quote and caption", () => {
    render(<AuthAside quote="A quote" caption="A caption" />);
    expect(screen.getByText(/A quote/)).toBeInTheDocument();
    expect(screen.getByText("A caption")).toBeInTheDocument();
  });
});

describe("NotFound", () => {
  it("explains the error and links home", () => {
    render(
      <MemoryRouter>
        <NotFound />
      </MemoryRouter>,
    );
    expect(screen.getByText("Error 404")).toBeInTheDocument();
    const home = screen.getByRole("link", { name: /back to home/i });
    expect(home).toHaveAttribute("href", "/");
  });
});
