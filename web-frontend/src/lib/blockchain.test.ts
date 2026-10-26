import { afterEach, describe, expect, it, vi } from "vitest";
import {
  explorerAddressUrl,
  explorerTxUrl,
  shortenHex,
} from "@/lib/blockchain";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("explorer URLs", () => {
  it("defaults to polygonscan", () => {
    expect(explorerTxUrl("0xabc")).toBe("https://polygonscan.com/tx/0xabc");
    expect(explorerAddressUrl("0xdef")).toBe(
      "https://polygonscan.com/address/0xdef",
    );
  });

  it("uses VITE_BLOCK_EXPLORER_URL and strips trailing slashes", () => {
    vi.stubEnv("VITE_BLOCK_EXPLORER_URL", "https://amoy.polygonscan.com///");
    expect(explorerTxUrl("0x1")).toBe("https://amoy.polygonscan.com/tx/0x1");
    expect(explorerAddressUrl("0x2")).toBe(
      "https://amoy.polygonscan.com/address/0x2",
    );
  });

  it("falls back to the default when the variable is empty", () => {
    vi.stubEnv("VITE_BLOCK_EXPLORER_URL", "");
    expect(explorerTxUrl("0x1")).toBe("https://polygonscan.com/tx/0x1");
  });
});

describe("shortenHex", () => {
  const hash = "0x1234567890abcdef1234567890abcdef12345678";

  it("shortens long hashes", () => {
    expect(shortenHex(hash)).toBe("0x123456...5678");
  });

  it("honours custom lead/trail", () => {
    expect(shortenHex(hash, 2, 2)).toBe("0x12...78");
  });

  it("leaves short values alone", () => {
    expect(shortenHex("0x1234")).toBe("0x1234");
    expect(shortenHex("")).toBe("");
  });
});
