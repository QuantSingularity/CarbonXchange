import {
  explorerAddressUrl,
  explorerTxUrl,
  shortenHex,
} from "../../utils/blockchain";

describe("explorer URLs", () => {
  it("builds transaction and address links on the default explorer", () => {
    expect(explorerTxUrl("0xabc")).toBe("https://polygonscan.com/tx/0xabc");
    expect(explorerAddressUrl("0xdef")).toBe(
      "https://polygonscan.com/address/0xdef",
    );
  });

  it("strips trailing slashes from a configured explorer URL", () => {
    jest.isolateModules(() => {
      jest.doMock("../../config/constants", () => ({
        FEATURES: { blockExplorerUrl: "https://explorer.example.com///" },
      }));
      const mod = require("../../utils/blockchain");
      expect(mod.explorerTxUrl("0x1")).toBe(
        "https://explorer.example.com/tx/0x1",
      );
    });
  });

  it("falls back to polygonscan when no explorer is configured", () => {
    jest.isolateModules(() => {
      jest.doMock("../../config/constants", () => ({
        FEATURES: { blockExplorerUrl: "" },
      }));
      const mod = require("../../utils/blockchain");
      expect(mod.explorerAddressUrl("0x2")).toBe(
        "https://polygonscan.com/address/0x2",
      );
    });
  });
});

describe("shortenHex", () => {
  const hash = "0x1234567890abcdef1234567890abcdef12345678";

  it("shortens long hashes to lead...trail", () => {
    expect(shortenHex(hash)).toBe("0x123456...5678");
  });

  it("honours custom lead and trail lengths", () => {
    expect(shortenHex(hash, 2, 2)).toBe("0x12...78");
  });

  it("returns short values unchanged", () => {
    expect(shortenHex("0x1234")).toBe("0x1234");
  });

  it("passes through empty values", () => {
    expect(shortenHex("")).toBe("");
    expect(shortenHex(null)).toBeNull();
    expect(shortenHex(undefined)).toBeUndefined();
  });
});
