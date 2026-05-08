import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "path";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    setupFiles: ["./vitest.setup.ts"],
    include: ["**/__tests__/**/*.test.ts", "**/__tests__/**/*.test.tsx"],
    globals: true,
    coverage: {
      provider: "v8",
      reporter: ["text", "json", "html", "lcov"],
      reportsDirectory: "./coverage",
      include: [
        "lib/**",
        "app/**",
        "components/**",
      ],
      exclude: [
        "**/__tests__/**",
        "**/node_modules/**",
        "**/*.test.ts",
        "**/*.test.tsx",
        "**/types.ts",
        "**/*.d.ts",
      ],
      thresholds: {
        lines: 5,
        branches: 3,
        functions: 5,
        statements: 5,
      },
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "."),
    },
  },
});
