function loadWith(extra) {
  let mod;
  jest.isolateModules(() => {
    jest.doMock("expo-constants", () => ({
      __esModule: true,
      default: { expoConfig: extra === undefined ? undefined : { extra } },
    }));
    mod = require("../../config/constants");
  });
  return mod;
}

describe("config/constants", () => {
  it("uses safe defaults when no expo config is available", () => {
    const { API_CONFIG, APP_CONFIG, FEATURES } = loadWith(undefined);
    expect(API_CONFIG.baseURL).toBe("http://localhost:5000/api");
    expect(API_CONFIG.timeout).toBe(30000);
    expect(API_CONFIG.logRequests).toBe(false);
    expect(APP_CONFIG.environment).toBe("development");
    expect(APP_CONFIG.debug).toBe(false);
    expect(FEATURES.blockchain).toBe(true);
    expect(FEATURES.blockExplorerUrl).toBe("https://polygonscan.com");
  });

  it("reads overrides from expo extra config", () => {
    const { API_CONFIG, APP_CONFIG, FEATURES } = loadWith({
      API_BASE_URL: "https://api.carbonxchange.io/api",
      APP_ENV: "production",
      DEBUG: "true",
      ENABLE_BLOCKCHAIN: "false",
      BLOCK_EXPLORER_URL: "https://amoy.polygonscan.com",
      LOG_API_REQUESTS: "true",
    });
    expect(API_CONFIG.baseURL).toBe("https://api.carbonxchange.io/api");
    expect(API_CONFIG.logRequests).toBe(true);
    expect(APP_CONFIG.environment).toBe("production");
    expect(APP_CONFIG.debug).toBe(true);
    expect(FEATURES.blockchain).toBe(false);
    expect(FEATURES.blockExplorerUrl).toBe("https://amoy.polygonscan.com");
  });

  it("only disables blockchain when the flag is exactly the string 'false'", () => {
    expect(loadWith({ ENABLE_BLOCKCHAIN: "true" }).FEATURES.blockchain).toBe(
      true,
    );
    expect(loadWith({ ENABLE_BLOCKCHAIN: "0" }).FEATURES.blockchain).toBe(true);
  });

  it("exposes a consistent default export", () => {
    const mod = loadWith(undefined);
    expect(mod.default).toEqual({
      APP_CONFIG: mod.APP_CONFIG,
      API_CONFIG: mod.API_CONFIG,
      FEATURES: mod.FEATURES,
      UI_CONSTANTS: mod.UI_CONSTANTS,
      ERROR_MESSAGES: mod.ERROR_MESSAGES,
      SUCCESS_MESSAGES: mod.SUCCESS_MESSAGES,
      VALIDATION: mod.VALIDATION,
    });
  });

  describe("VALIDATION.EMAIL_REGEX", () => {
    const { VALIDATION } = loadWith(undefined);

    it.each(["a@b.co", "first.last@example.com", "x+tag@sub.domain.org"])(
      "accepts %s",
      (email) => {
        expect(VALIDATION.EMAIL_REGEX.test(email)).toBe(true);
      },
    );

    it.each(["", "plain", "a@b", "a b@c.com", "@c.com", "a@.com "])(
      "rejects %p",
      (email) => {
        expect(VALIDATION.EMAIL_REGEX.test(email)).toBe(false);
      },
    );
  });
});
