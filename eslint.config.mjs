import { defineConfig, globalIgnores } from "eslint/config";
import next from "@next/eslint-plugin-next";
import ts from "typescript-eslint";

export default defineConfig(
  globalIgnores(["web/dist/**", "web/shims/**", "web/build.mjs", ".next/**", "next-env.d.ts", "test-results/**", "playwright-report/**"]),
  ts.configs.recommended,
  next.configs["core-web-vitals"],
);
