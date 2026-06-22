import path from "path"
import { defineConfig } from "vitest/config"

export default defineConfig({
  resolve: {
    alias: {
      "@/convex": path.resolve(__dirname, "./convex"),
      "@": path.resolve(__dirname, "./src"),
    },
  },
  test: {
    environment: "edge-runtime",
    testTimeout: 15_000,
    setupFiles: ["./vitest.setup.ts"],
    include: [
      "apps/**/*.test.{ts,tsx,js,jsx}",
      "convex/**/*.test.{ts,tsx,js,jsx}",
      "scripts/**/*.test.{ts,tsx,js,jsx}",
      "src/**/*.test.{ts,tsx,js,jsx}",
      "packages/**/*.test.{ts,tsx,js,jsx}",
    ],
  },
})
