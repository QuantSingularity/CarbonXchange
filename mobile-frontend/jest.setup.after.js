/* eslint-env jest */
// Runs after the Jest framework is installed (so beforeAll/afterAll exist).
// Keeps test output readable: the app logs API requests / boundary errors.

const noisy = ["ErrorBoundary:", "[API]"];
// TouchableOpacity animates its opacity on a timer after every press, and
// VirtualizedList batches its render window on a timer. React reports both as
// un-act()ed updates. They are internal to React Native and unrelated to the
// behaviour under test.
const isNoisy = (args) =>
  typeof args[0] === "string" &&
  (noisy.some((n) => args[0].startsWith(n)) ||
    (args[0].includes("not wrapped in act") &&
      (String(args[1]).startsWith("Animated(") ||
        String(args[1]) === "VirtualizedList")));

let errorSpy;
let logSpy;

beforeAll(() => {
  const originalError = console.error;
  const originalLog = console.log;
  errorSpy = jest.spyOn(console, "error").mockImplementation((...args) => {
    if (!isNoisy(args)) originalError(...args);
  });
  logSpy = jest.spyOn(console, "log").mockImplementation((...args) => {
    if (!isNoisy(args)) originalLog(...args);
  });
});

afterAll(() => {
  errorSpy?.mockRestore();
  logSpy?.mockRestore();
});
