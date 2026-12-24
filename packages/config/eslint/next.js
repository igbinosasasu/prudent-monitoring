import nextPlugin from "@next/eslint-plugin-next";
import { config as reactLibrary } from "./react-library.js";

export const config = [
  ...reactLibrary,
  {
    plugins: { "@next/next": nextPlugin },
    rules: {
      ...nextPlugin.configs.recommended.rules,
      ...nextPlugin.configs["core-web-vitals"].rules,
    },
  },
];
