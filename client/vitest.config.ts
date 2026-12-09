import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Node env: Node 20+ provides fetch/Headers/FormData globally, so the
    // service/unit tests run without jsdom. Browser-only globals (e.g. window)
    // are stubbed per-test where needed.
    environment: "node",
    globals: true,
    include: ["src/**/*.test.{ts,tsx}"],
  },
});
