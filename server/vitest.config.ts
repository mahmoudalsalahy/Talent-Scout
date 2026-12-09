import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
    // Provide the minimum env so importing src/config/env.ts does not exit the
    // process when a real server/.env is absent (e.g. in CI). These are dummy
    // values — the unit tests never open a DB connection or send email.
    env: {
      NODE_ENV: "test",
      DATABASE_URL: "postgresql://test:test@localhost:5432/test",
      JWT_SECRET: "test-secret",
      SMTP_HOST: "",
    },
  },
});
