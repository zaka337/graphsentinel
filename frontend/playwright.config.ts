import { randomBytes } from "node:crypto";
import { defineConfig } from "@playwright/test";

// A new password at every run. The test workers and the backend below inherit it.
process.env.E2E_LOGIN ??= randomBytes(12).toString("hex");

const python = process.env.PYTHON ?? (process.platform === "win32" ? ".venv\\Scripts\\python" : ".venv/bin/python");

/** Runs against a temporary database on its own ports. OrientDB must be running and the frontend built. */
export default defineConfig({
  testDir: "e2e",
  outputDir: "test-results",
  timeout: 30_000,
  expect: { timeout: 8_000 },
  workers: 3,
  fullyParallel: false,
  globalTeardown: "./e2e/teardown.ts",
  // The installed Chrome is used, so no browser has to be downloaded.
  use: { baseURL: "http://localhost:3010", channel: "chrome", viewport: { width: 1440, height: 900 }, trace: "retain-on-failure" },
  projects: [
    { name: "sign-in", testMatch: "setup.ts" },
    { name: "chrome", testMatch: "*.spec.ts", dependencies: ["sign-in"] },
  ],
  webServer: [
    {
      command: `${python} tests/browser_server.py`,
      cwd: "../backend",
      url: "http://127.0.0.1:8010/api/v1/health",
      timeout: 300_000,
      reuseExistingServer: false,
    },
    {
      command: "npx next start --port 3010",
      env: { BACKEND_URL: "http://127.0.0.1:8010", NEXT_TELEMETRY_DISABLED: "1" },
      url: "http://localhost:3010/login",
      reuseExistingServer: false,
    },
  ],
});
