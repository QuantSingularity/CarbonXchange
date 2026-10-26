import {
  formatCurrency,
  formatDate,
  formatDateTime,
  formatNumber,
  formatPercent,
  humanize,
  initials,
} from "../../utils/format";

describe("formatCurrency", () => {
  it("formats USD with two decimals", () => {
    expect(formatCurrency(1234.5)).toBe("$1,234.50");
    expect(formatCurrency(0)).toBe("$0.00");
  });

  it("supports other currencies", () => {
    expect(formatCurrency(10, "EUR")).toContain("10.00");
  });

  it.each([null, undefined, NaN])("returns a dash for %p", (value) => {
    expect(formatCurrency(value)).toBe("-");
  });

  it("falls back to a plain dollar string for an invalid currency code", () => {
    expect(formatCurrency(5, "not-a-currency")).toBe("$5.00");
  });
});

describe("formatNumber", () => {
  it("groups thousands and caps fraction digits", () => {
    expect(formatNumber(1234567.891)).toBe("1,234,567.89");
    expect(formatNumber(1234.5678, 0)).toBe("1,235");
    expect(formatNumber(1.23456, 4)).toBe("1.2346");
  });

  it.each([null, undefined, NaN])("returns a dash for %p", (value) => {
    expect(formatNumber(value)).toBe("-");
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

  it.each([null, undefined, NaN])("returns a dash for %p", (value) => {
    expect(formatPercent(value)).toBe("-");
  });
});

describe("formatDate / formatDateTime", () => {
  it("formats an ISO date", () => {
    expect(formatDate("2024-03-15T12:00:00Z")).toBe("Mar 15, 2024");
  });

  it("includes the time in formatDateTime", () => {
    expect(formatDateTime("2024-03-15T12:00:00Z")).toMatch(/Mar 1[45], 2024/);
    expect(formatDateTime("2024-03-15T12:00:00Z")).toMatch(/\d{2}:\d{2}/);
  });

  it.each([null, undefined, "", "not-a-date"])("returns a dash for %p", (v) => {
    expect(formatDate(v)).toBe("-");
    expect(formatDateTime(v)).toBe("-");
  });
});

describe("humanize", () => {
  it("title-cases snake_case values", () => {
    expect(humanize("partially_filled")).toBe("Partially Filled");
    expect(humanize("ACTIVE")).toBe("Active");
    expect(humanize("renewable_energy")).toBe("Renewable Energy");
  });

  it.each([null, undefined, ""])("returns a dash for %p", (value) => {
    expect(humanize(value)).toBe("-");
  });
});

describe("initials", () => {
  it("returns upper-cased initials", () => {
    expect(initials("ada", "lovelace")).toBe("AL");
  });

  it("trims whitespace before taking the first letter", () => {
    expect(initials("  ada", " lovelace")).toBe("AL");
  });

  it("handles a missing last name", () => {
    expect(initials("Ada")).toBe("A");
  });

  it("falls back to U when both names are missing", () => {
    expect(initials()).toBe("U");
    expect(initials("", "")).toBe("U");
    expect(initials(null, undefined)).toBe("U");
  });
});
