import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { e2eDirectory } from "./repo-paths";
import {
  MISSING_RUN_ENVIRONMENT,
  problemReportLaunch,
  webServerLaunchFor,
} from "./web-server";
import { workerSlotOf } from "./worker-slots";

const PROBLEM = "The repo root .env.e2e is missing.";
const ENVIRONMENT = {
  secretKey: "sk_test_e2e",
  webhookSigningSecret: "whsec_e2e",
};
const RUN_DIRECTORY = resolve(e2eDirectory, ".runtime/runs/mabc12xy");

beforeEach(() => {
  vi.stubEnv("DATABASE_NAME", "eli_coach_platform");
  vi.stubEnv("E2E_RUN_ID", "mabc12xy");
  vi.stubEnv("E2E_APP_PORTS", "51001,51002");
  vi.stubEnv("E2E_EMAIL_CAPTURE_PORT", "51099");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("problemReportLaunch", () => {
  it("fails the web server start by saying how to start the suite", () => {
    // arrange
    const launch = problemReportLaunch(MISSING_RUN_ENVIRONMENT);

    // act
    const run = spawnSync(launch.command, {
      encoding: "utf8",
      env: { ...process.env, ...launch.env },
      shell: true,
    });

    // assert
    expect(run.status).not.toBe(0);
    expect(run.stderr).toContain(
      "The e2e suite was started without its run environment. Start it with pnpm test:e2e.",
    );
  });
});

describe("webServerLaunchFor", () => {
  it("fails the web server start with the environment problem on stderr", () => {
    // arrange
    const launch = webServerLaunchFor({ problem: PROBLEM }, workerSlotOf(0));

    // act
    const run = spawnSync(launch.command, {
      encoding: "utf8",
      env: { ...process.env, ...launch.env },
      shell: true,
    });

    // assert
    expect(run.status).not.toBe(0);
    expect(run.stderr).toContain(PROBLEM);
  });

  it("starts the dev server with the Stripe test keys when the environment is ready", () => {
    // arrange
    const reading = { environment: ENVIRONMENT };

    // act
    const launch = webServerLaunchFor(reading, workerSlotOf(0));

    // assert
    expect(launch.command).toBe(
      "node ./node_modules/@react-router/dev/bin.cjs dev . --config e2e/vite.config.ts --host localhost --port 51001 --strictPort",
    );
    expect(launch.env).toMatchObject({
      STRIPE_SECRET_KEY: "sk_test_e2e",
      STRIPE_WEBHOOK_SIGNING_SECRET: "whsec_e2e",
    });
  });

  it.each([
    {
      index: 0,
      expected: {
        E2E_SERVER_CLOCK_FILE: resolve(RUN_DIRECTORY, "server-clock/slot-0"),
        PUBLIC_APP_URL: "http://localhost:51001",
        ASSESSMENT_CALL_COACH_EMAIL: "coach-notifications-0@e2e.invalid",
        DATABASE_NAME: "eli_coach_platform_e2e_run_mabc12xy_0",
        RESEND_BASE_URL: "http://127.0.0.1:51099",
        STORE_ASSET_ROOT: resolve(RUN_DIRECTORY, "storage/slot-0/store-assets"),
        CLIENT_MEDIA_ROOT: resolve(
          RUN_DIRECTORY,
          "storage/slot-0/client-media",
        ),
        CLIENT_RESOURCE_ROOT: resolve(
          RUN_DIRECTORY,
          "storage/slot-0/client-resources",
        ),
        EXERCISE_VIDEO_ROOT: resolve(
          RUN_DIRECTORY,
          "storage/slot-0/exercise-videos",
        ),
        RECIPE_PHOTO_ROOT: resolve(
          RUN_DIRECTORY,
          "storage/slot-0/recipe-photos",
        ),
      },
    },
    {
      index: 1,
      expected: {
        E2E_SERVER_CLOCK_FILE: resolve(RUN_DIRECTORY, "server-clock/slot-1"),
        PUBLIC_APP_URL: "http://localhost:51002",
        ASSESSMENT_CALL_COACH_EMAIL: "coach-notifications-1@e2e.invalid",
        DATABASE_NAME: "eli_coach_platform_e2e_run_mabc12xy_1",
        RESEND_BASE_URL: "http://127.0.0.1:51099",
        STORE_ASSET_ROOT: resolve(RUN_DIRECTORY, "storage/slot-1/store-assets"),
        CLIENT_MEDIA_ROOT: resolve(
          RUN_DIRECTORY,
          "storage/slot-1/client-media",
        ),
        CLIENT_RESOURCE_ROOT: resolve(
          RUN_DIRECTORY,
          "storage/slot-1/client-resources",
        ),
        EXERCISE_VIDEO_ROOT: resolve(
          RUN_DIRECTORY,
          "storage/slot-1/exercise-videos",
        ),
        RECIPE_PHOTO_ROOT: resolve(
          RUN_DIRECTORY,
          "storage/slot-1/recipe-photos",
        ),
      },
    },
  ])(
    "serves slot $index on its own port, address, mailbox, database and storage folders",
    ({ index, expected }) => {
      // arrange
      const reading = { environment: ENVIRONMENT };

      // act
      const launch = webServerLaunchFor(reading, workerSlotOf(index));

      // assert
      expect(launch.env).toMatchObject(expected);
    },
  );
});
