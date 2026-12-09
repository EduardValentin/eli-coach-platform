import { spawnSync } from "node:child_process";

import { describe, expect, it } from "vitest";

import { webServerLaunchFor } from "./web-server";
import type { WorkerSlot } from "./worker-slots";

const PROBLEM = "The repo root .env.e2e is missing.";
const ENVIRONMENT = {
  secretKey: "sk_test_e2e",
  webhookSigningSecret: "whsec_e2e",
};
const SLOT: WorkerSlot = {
  index: 0,
  appPort: 3100,
  appUrl: "http://localhost:3100",
  databaseName: "eli_coach_platform_e2e_0",
  storageRoot: "/suite/storage/slot-0",
  serverClockFile: "/suite/server-clock/slot-0",
  coachNotificationEmail: "coach-notifications-0@e2e.invalid",
};
const OTHER_SLOT: WorkerSlot = {
  index: 1,
  appPort: 3101,
  appUrl: "http://localhost:3101",
  databaseName: "eli_coach_platform_e2e_1",
  storageRoot: "/suite/storage/slot-1",
  serverClockFile: "/suite/server-clock/slot-1",
  coachNotificationEmail: "coach-notifications-1@e2e.invalid",
};

describe("webServerLaunchFor", () => {
  it("fails the web server start with the environment problem on stderr", () => {
    // arrange
    const launch = webServerLaunchFor({ problem: PROBLEM }, SLOT);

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
    const launch = webServerLaunchFor(reading, SLOT);

    // assert
    expect(launch.command).toBe("pnpm dev:e2e");
    expect(launch.env).toMatchObject({
      STRIPE_SECRET_KEY: "sk_test_e2e",
      STRIPE_WEBHOOK_SIGNING_SECRET: "whsec_e2e",
    });
  });

  it.each([
    {
      slot: SLOT,
      expected: {
        E2E_APP_PORT: "3100",
        E2E_SERVER_CLOCK_FILE: "/suite/server-clock/slot-0",
        PUBLIC_APP_URL: "http://localhost:3100",
        ASSESSMENT_CALL_COACH_EMAIL: "coach-notifications-0@e2e.invalid",
        DATABASE_NAME: "eli_coach_platform_e2e_0",
        STORE_ASSET_ROOT: "/suite/storage/slot-0/store-assets",
        CLIENT_MEDIA_ROOT: "/suite/storage/slot-0/client-media",
        CLIENT_RESOURCE_ROOT: "/suite/storage/slot-0/client-resources",
        EXERCISE_VIDEO_ROOT: "/suite/storage/slot-0/exercise-videos",
        RECIPE_PHOTO_ROOT: "/suite/storage/slot-0/recipe-photos",
      },
    },
    {
      slot: OTHER_SLOT,
      expected: {
        E2E_APP_PORT: "3101",
        E2E_SERVER_CLOCK_FILE: "/suite/server-clock/slot-1",
        PUBLIC_APP_URL: "http://localhost:3101",
        ASSESSMENT_CALL_COACH_EMAIL: "coach-notifications-1@e2e.invalid",
        DATABASE_NAME: "eli_coach_platform_e2e_1",
        STORE_ASSET_ROOT: "/suite/storage/slot-1/store-assets",
        CLIENT_MEDIA_ROOT: "/suite/storage/slot-1/client-media",
        CLIENT_RESOURCE_ROOT: "/suite/storage/slot-1/client-resources",
        EXERCISE_VIDEO_ROOT: "/suite/storage/slot-1/exercise-videos",
        RECIPE_PHOTO_ROOT: "/suite/storage/slot-1/recipe-photos",
      },
    },
  ])(
    "serves slot $slot.index on its own port, address, mailbox, database and storage folders",
    ({ slot, expected }) => {
      // arrange
      const reading = { environment: ENVIRONMENT };

      // act
      const launch = webServerLaunchFor(reading, slot);

      // assert
      expect(launch.env).toMatchObject(expected);
    },
  );
});
