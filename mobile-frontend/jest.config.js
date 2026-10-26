module.exports = {
  preset: "jest-expo",
  transformIgnorePatterns: [
    "node_modules/(?!((jest-)?react-native|@react-native(-community)?|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|@unimodules/.*|unimodules|sentry-expo|native-base|react-native-svg|@rneui/.*|react-redux|@reduxjs/toolkit|immer))",
  ],
  setupFiles: ["<rootDir>/jest.setup.js"],
  setupFilesAfterEnv: [
    "@testing-library/jest-native/extend-expect",
    "<rootDir>/jest.setup.after.js",
  ],
  testPathIgnorePatterns: ["/node_modules/", "/src/testUtils/"],
  collectCoverageFrom: [
    "src/**/*.js",
    "!src/testUtils/**",
    "!src/__tests__/**",
  ],
  // moduleNameMapper: {
  //   // Handle asset imports (e.g., .png, .jpg) if they cause issues
  //   "\\.(jpg|jpeg|png|gif|eot|otf|webp|svg|ttf|woff|woff2|mp4|webm|wav|mp3|m4a|aac|oga)$": "<rootDir>/__mocks__/fileMock.js"
  // }
};
