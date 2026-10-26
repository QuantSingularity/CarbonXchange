// Manual axios mock used by every Jest test (auto-applied because it lives
// next to node_modules).
//
// - `axios.create()` returns a single shared, *callable* instance so the
//   retry path in services/api.js (`apiClient(original)`) can be exercised.
// - Interceptor handlers are recorded instead of being invoked, so tests can
//   drive them directly via `axios._handlers`.
// - `isAxiosError` mirrors the real implementation closely enough for the
//   code under test.

const handlers = { request: [], response: [] };

const instance = jest.fn(() => Promise.resolve({ data: {} }));
instance.get = jest.fn();
instance.post = jest.fn();
instance.put = jest.fn();
instance.patch = jest.fn();
instance.delete = jest.fn();
instance.interceptors = {
  request: {
    use: jest.fn((onFulfilled, onRejected) => {
      handlers.request.push({ onFulfilled, onRejected });
      return handlers.request.length - 1;
    }),
  },
  response: {
    use: jest.fn((onFulfilled, onRejected) => {
      handlers.response.push({ onFulfilled, onRejected });
      return handlers.response.length - 1;
    }),
  },
};

const create = jest.fn(() => instance);

const axiosMock = {
  create,
  get: jest.fn(),
  post: jest.fn(),
  put: jest.fn(),
  delete: jest.fn(),
  isAxiosError: (error) => Boolean(error && error.isAxiosError === true),
  // Test-only escape hatches
  _instance: instance,
  _handlers: handlers,
};

module.exports = axiosMock;
module.exports.default = axiosMock;
module.exports.__esModule = true;
