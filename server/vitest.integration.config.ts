import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.int.test.ts"],
    env: {
      NODE_ENV: "test",
      DATABASE_URL:
        process.env.DATABASE_URL ??
        "postgresql://postgres:postgres@localhost:5432/talentscout_test",
      JWT_SECRET: "test-secret",
      SMTP_HOST: "",
      RUN_DB_TESTS: "1",
    },
    hookTimeout: 30_000,
    testTimeout: 30_000,
  },
});
