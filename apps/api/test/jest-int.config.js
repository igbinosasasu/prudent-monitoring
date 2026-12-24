module.exports = {
  rootDir: "..",
  roots: ["<rootDir>/test"],
  testEnvironment: "node",
  testRegex: ".*\\.int-spec\\.ts$",
  moduleFileExtensions: ["js", "json", "ts"],
  transform: {
    "^.+\\.ts$": ["ts-jest", { tsconfig: "<rootDir>/test/tsconfig.jest.json" }],
  },
};
