import { defineConfig, devices } from "@playwright/test";

import { repoRootDirectory } from "./support/repo-paths";
import {
  MISSING_RUN_ENVIRONMENT,
  problemReportLaunch,
  readWebServerEnvironment,
  webServerLaunchFor,
} from "./support/web-server";
import {
  reportDirectoryOf,
  resultsDirectoryOf,
  workerSlots,
} from "./support/worker-slots";

// knip imports this config: a missing .env.e2e fails the web server start, not the import.
const webServerEnvironment = readWebServerEnvironment();
const slots = workerSlots();
const runId = process.env.E2E_RUN_ID ?? "no-run";

// Local-only suite: no CI wiring yet (see docs/CLERK.md's "E2E lane"), so
// there is no CI-vs-local branching here the way a shipped Playwright config
// usually has.
export default defineConfig({
  testDir: "./journeys",
  // Each worker has its own app server, database, coach mailbox and storage folders (support/worker-slots.ts), so files run side by side; the tests of one file still run in order.
  fullyParallel: false,
  workers: Math.max(slots.length, 1),
  retries: 0,
  // Playwright resolves relative output paths against the process cwd, not
  // the config file's own directory — pinned explicitly so artifacts always
  // land under e2e/ regardless of where `test:e2e` is invoked from.
  outputDir: resultsDirectoryOf(runId),
  reporter: [
    [
      "html",
      {
        outputFolder: reportDirectoryOf(runId),
        open: "never",
      },
    ],
  ],
  // The hosted Account Portal's bot-protection challenge can take a few
  // retries to settle (see clerk-cookie-writes.ts's submitUntilAdvanced) — a
  // journey that completes two or three Clerk hosted-page steps needs more
  // than Playwright's 30s default to absorb that without going flaky.
  timeout: 90_000,
  use: {
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"], channel: "chrome" },
    },
  ],
  globalSetup: "./support/global-setup.ts",
  // Deletes every Clerk user this run's journeys created — see
  // support/global-teardown.ts and docs/CLERK.md's E2E lane section.
  globalTeardown: "./support/global-teardown.ts",
  webServer:
    slots.length === 0
      ? {
          ...problemReportLaunch(MISSING_RUN_ENVIRONMENT),
          // Playwright only waits for, and reports the exit of, a server with
          // a url. Nothing can listen on port 0.
          url: "http://localhost:0",
        }
      : slots.map((slot) => ({
          ...webServerLaunchFor(webServerEnvironment, slot),
          name: `slot ${slot.index}`,
          // The e2e tree lives under apps/platform, but `pnpm dev:e2e` is a root
          // script (it also carries the LOCAL_POSTGRES_PORT/DATABASE_PORT wiring the
          // bare `apps/platform` script doesn't) — the webServer has to run from the
          // repo root to resolve it.
          cwd: repoRootDirectory,
          url: `${slot.appUrl}/readyz`,
          reuseExistingServer: false,
          stdout: "pipe" as const,
          // The dev server compiles the full Vite/React Router graph on first
          // request; a generous ceiling keeps a cold start from racing the suite.
          timeout: 120_000,
        })),
});
