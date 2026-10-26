import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  formatNumber,
  formatPercent,
  formatRelativeTime,
  humanize,
  initials,
  sideTone,
  statusTone,
} from "@/lib/format";

describe("formatCurrency", () => {
  it("formats USD with two decimals", () => {
    expect(formatCurrency(1234.5)).toBe("$1,234.50");
    expect(formatCurrency(0)).toBe("$0.00");
    expect(formatCurrency(-9.999)).toBe("-$10.00");
  });

  it("supports other currencies", () => {
    expect(formatCurrency(10, "EUR")).toBe("€10.00");
  });

  it.each([null, undefined, NaN])("renders %s as a placeholder", (value) => {
    expect(formatCurrency(value as number | null | undefined)).toBe("--");
  });
});

describe("formatNumber", () => {
  it("groups thousands and caps fraction digits", () => {
    expect(formatNumber(1234567.891)).toBe("1,234,567.89");
    expect(formatNumber(1234.5678, 0)).toBe("1,235");
    expect(formatNumber(1.23456, 4)).toBe("1.2346");
  });

  it.each([null, undefined, NaN])("renders %s as a placeholder", (value) => {
    expect(formatNumber(value as number | null | undefined)).toBe("--");
  });
});

describe("formatPercent", () => {
  it("prefixes positive values with a plus sign", () => {
    expect(formatPercent(5)).toBe("+5.00%");
  });

  it("does not prefix zero or negative values", () => {
    expect(formatPercent(0)).toBe("0.00%");
    expect(formatPercent(-3.456)).toBe("-3.46%");
  });

  it("respects the digits argument", () => {
    expect(formatPercent(1.23456, 1)).toBe("+1.2%");
  });

  it.each([null, undefined, NaN])("renders %s as a placeholder", (value) => {
    expect(formatPercent(value as number | null | undefined)).toBe("--");
  });
});

describe("formatDate / formatDateTime", () => {
  it("formats an ISO date", () => {
    expect(formatDate("2024-03-15T12:00:00Z")).toBe("Mar 15, 2024");
  });

  it("includes the time in formatDateTime", () => {
    const out = formatDateTime("2024-03-15T12:00:00Z");
    expect(out).toMatch(/Mar 1[45], 2024/);
    expect(out).toMatch(/\d{2}:\d{2}/);
  });

  it.each([null, undefined, "", "not-a-date"])(
    "renders %j as a placeholder",
    (v) => {
      expect(formatDate(v)).toBe("--");
      expect(formatDateTime(v)).toBe("--");
      expect(formatRelativeTime(v)).toBe("--");
    },
  );
});

describe("formatRelativeTime", () => {
  const NOW = new Date("2024-06-15T12:00:00Z");

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const ago = (ms: number) => new Date(NOW.getTime() - ms).toISOString();
  const MIN = 60_000;
  const HOUR = 60 * MIN;
  const DAY = 24 * HOUR;

  it("uses seconds for very recent timestamps", () => {
    expect(formatRelativeTime(ago(10_000))).toBe("10 seconds ago");
  });

  it("uses minutes, hours and days", () => {
    expect(formatRelativeTime(ago(5 * MIN))).toBe("5 minutes ago");
    expect(formatRelativeTime(ago(3 * HOUR))).toBe("3 hours ago");
    expect(formatRelativeTime(ago(2 * DAY))).toBe("2 days ago");
  });

  it("uses months and years", () => {
    expect(formatRelativeTime(ago(60 * DAY))).toBe("2 months ago");
    expect(formatRelativeTime(ago(800 * DAY))).toBe("2 years ago");
  });

  it("describes the future", () => {
    expect(
      formatRelativeTime(new Date(NOW.getTime() + 3 * HOUR).toISOString()),
    ).toBe("in 3 hours");
  });

  it("uses natural wording for adjacent days", () => {
    expect(formatRelativeTime(ago(DAY))).toBe("yesterday");
  });
});

describe("humanize", () => {
  it("title-cases snake_case values", () => {
    expect(humanize("partially_filled")).toBe("Partially Filled");
    expect(humanize("ACTIVE")).toBe("Active");
    expect(humanize("renewable_energy")).toBe("Renewable Energy");
  });

  it.each([null, undefined, ""])("renders %j as a placeholder", (value) => {
    expect(humanize(value)).toBe("--");
  });
});

describe("initials", () => {
  it("returns upper-cased initials", () => {
    expect(initials("ada", "lovelace")).toBe("AL");
  });

  it("trims whitespace", () => {
    expect(initials("  ada", " lovelace")).toBe("AL");
  });

  it("handles a missing last name", () => {
    expect(initials("Ada")).toBe("A");
  });

  it("falls back to U", () => {
    expect(initials()).toBe("U");
    expect(initials("", "")).toBe("U");
    expect(initials(null, undefined)).toBe("U");
  });
});

describe("sideTone", () => {
  it("uses gain styling for buys", () => {
    expect(sideTone("buy")).toContain("text-gain");
  });

  it.each(["sell", null, undefined, "other"])(
    "uses loss styling for %s",
    (side) => {
      expect(sideTone(side)).toContain("text-loss");
    },
  );
});

describe("statusTone", () => {
  it.each([
    "active",
    "approved",
    "filled",
    "settled",
    "completed",
    "verified",
    "confirmed",
    "ACTIVE",
  ])("marks %s as positive", (status) => {
    expect(statusTone(status)).toContain("text-gain");
  });

  it.each([
    "pending",
    "pending_review",
    "in_progress",
    "open",
    "under_review",
    "partially_filled",
  ])("marks %s as in-progress", (status) => {
    expect(statusTone(status)).toContain("amber");
  });

  it.each([
    "rejected",
    "cancelled",
    "suspended",
    "expired",
    "failed",
    "closed",
    "locked",
  ])("marks %s as negative", (status) => {
    expect(statusTone(status)).toContain("text-loss");
  });

  it.each(["unknown", "", null, undefined])(
    "falls back to muted for %j",
    (status) => {
      expect(statusTone(status)).toContain("text-muted-foreground");
    },
  );
});
