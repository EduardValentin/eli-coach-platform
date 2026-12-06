import { spawnSync } from "node:child_process";

import { describe, expect, it } from "vitest";

import { COACH_NOTIFICATION_EMAIL } from "./email-capture";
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

  it("sends the coach's notifications to the address the email capture answers for", () => {
    // arrange
    const reading = { environment: ENVIRONMENT };

    // act
    const launch = webServerLaunchFor(reading, SLOT);

    // assert
    expect(launch.env.ASSESSMENT_CALL_COACH_EMAIL).toBe(
      COACH_NOTIFICATION_EMAIL,
    );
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

  it("points the server at the slot's own database and storage folders", () => {
    // arrange
    const reading = { environment: ENVIRONMENT };

    // act
    const launch = webServerLaunchFor(reading, SLOT);

    // assert
    expect(launch.env).toMatchObject({
      DATABASE_NAME: "eli_coach_platform_e2e_0",
      STORE_ASSET_ROOT: "/suite/storage/slot-0/store-assets",
      CLIENT_MEDIA_ROOT: "/suite/storage/slot-0/client-media",
      CLIENT_RESOURCE_ROOT: "/suite/storage/slot-0/client-resources",
      EXERCISE_VIDEO_ROOT: "/suite/storage/slot-0/exercise-videos",
      RECIPE_PHOTO_ROOT: "/suite/storage/slot-0/recipe-photos",
    });
  });
});
