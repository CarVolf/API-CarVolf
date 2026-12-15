import { defineConfig } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// The same rules this code had when it lived in apps/garage (apps/garage/eslint.config.mjs).
// No pages or JSX here, so the pages-directory link rule has nothing to check.
export default defineConfig([...nextVitals, ...nextTs, { rules: { "@next/next/no-html-link-for-pages": "off" } }]);
