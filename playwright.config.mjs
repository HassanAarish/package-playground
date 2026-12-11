import { defineConfig, devices } from "@playwright/test";

// The end-to-end tests run their own API and web app, on ports of their own, with an
// in-memory database. Every setting is given explicitly, so a .env (a real MONGO_URL or
// Stripe keys) never leaks into a test run.
const API_PORT = 4700;
const WEB_PORT = 3700;
const settings = {
  MONGO_URL: "",
  JWT_SECRET: "",
  TWO_FACTOR_KEY: "",
  STRIPE_SECRET_KEY: "",
  STRIPE_WEBHOOK_SECRET: "",
  PUBLIC_API_URL: "",
};

export default defineConfig({
  testDir: "e2e",
  // Two-factor tests sometimes wait for the next 30-second code.
  timeout: 120_000,
  expect: { timeout: 10_000 },
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: { ...devices["Desktop Chrome"], baseURL: `http://localhost:${WEB_PORT}`, trace: "retain-on-failure" },
  webServer: [
    {
      command: "node apps/api/src/server.js",
      url: `http://localhost:${API_PORT}/api/health`,
      env: { ...settings, PORT: String(API_PORT), WEB_URL: `http://localhost:${WEB_PORT}` },
      reuseExistingServer: false,
      timeout: 120_000,
    },
    {
      // A production build, like the real site.
      command: `npm run build -w apps/web && npx next start apps/web -p ${WEB_PORT}`,
      url: `http://localhost:${WEB_PORT}`,
      env: { ...settings, API_URL: `http://localhost:${API_PORT}` },
      reuseExistingServer: false,
      timeout: 240_000,
    },
  ],
});
