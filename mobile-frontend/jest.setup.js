/* eslint-env jest */
// Global Jest setup for the mobile app.
//
// Native modules that have no JS implementation under Jest are replaced here
// so individual test files stay small and focused.

// ---- expo-secure-store: in-memory implementation -------------------------
jest.mock("expo-secure-store", () => {
  const store = new Map();
  return {
    __store: store,
    getItemAsync: jest.fn(async (key) =>
      store.has(key) ? store.get(key) : null,
    ),
    setItemAsync: jest.fn(async (key, value) => {
      store.set(key, value);
    }),
    deleteItemAsync: jest.fn(async (key) => {
      store.delete(key);
    }),
  };
});

// ---- @expo/vector-icons: render the icon name as text ---------------------
jest.mock("@expo/vector-icons", () => {
  const mockReact = require("react");
  const { Text } = require("react-native");
  const Ionicons = ({ name, testID }) =>
    mockReact.createElement(Text, { testID: testID || `icon-${name}` }, name);
  return { Ionicons, default: { Ionicons } };
});

// ---- react-native-chart-kit: the SVG chart is irrelevant to unit tests -----
jest.mock("react-native-chart-kit", () => {
  const mockReact = require("react");
  const { View } = require("react-native");
  return {
    PieChart: (props) =>
      mockReact.createElement(View, {
        testID: "pie-chart",
        accessibilityLabel: JSON.stringify(props.data.map((d) => d.name)),
      }),
  };
});
