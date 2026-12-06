import { E2E_APP_URL } from "./e2e-app";
import { COACH_NOTIFICATION_EMAIL, EMAIL_CAPTURE_URL } from "./email-capture";
import {
  MISSING_E2E_ENVIRONMENT_FILE,
  hasE2eEnvironmentFile,
  loadE2eEnvironment,
} from "./env";
import {
  readStripeTestEnvironment,
  type StripeTestEnvironmentReading,
} from "./stripe-environment";
import { storageFolderOf, type WorkerSlot } from "./worker-slots";

export type WebServerLaunch = {
  command: string;
  env: Record<string, string>;
};

const REPORT_ENVIRONMENT_PROBLEM_COMMAND =
  'node -e "console.error(process.env.E2E_ENVIRONMENT_PROBLEM); process.exit(1)"';

export function readWebServerEnvironment(): StripeTestEnvironmentReading {
  if (!hasE2eEnvironmentFile()) {
    return { problem: MISSING_E2E_ENVIRONMENT_FILE };
  }

  loadE2eEnvironment();
  return readStripeTestEnvironment();
}

export function webServerLaunchFor(
  reading: StripeTestEnvironmentReading,
  slot: WorkerSlot,
): WebServerLaunch {
  if ("problem" in reading) {
    return {
      command: REPORT_ENVIRONMENT_PROBLEM_COMMAND,
      env: { E2E_ENVIRONMENT_PROBLEM: reading.problem },
    };
  }

  return {
    command: "pnpm dev:e2e",
    env: {
      ASSESSMENT_CALL_COACH_EMAIL: COACH_NOTIFICATION_EMAIL,
      CLIENT_MEDIA_ROOT: storageFolderOf(slot, "clientMedia"),
      CLIENT_RESOURCE_ROOT: storageFolderOf(slot, "clientResources"),
      DATABASE_NAME: slot.databaseName,
      EXERCISE_VIDEO_ROOT: storageFolderOf(slot, "exerciseVideos"),
      IDENTITY_PROVIDER: "clerk",
      PAYMENTS_PROVIDER: "stripe",
      PRODUCT_EMAIL_PROVIDER: "resend",
      PUBLIC_APP_URL: E2E_APP_URL,
      RECIPE_PHOTO_ROOT: storageFolderOf(slot, "recipePhotos"),
      RESEND_API_KEY: "re_e2e_email_capture",
      RESEND_BASE_URL: EMAIL_CAPTURE_URL,
      STORE_ASSET_ROOT: storageFolderOf(slot, "storeAssets"),
      STRIPE_SECRET_KEY: reading.environment.secretKey,
      STRIPE_WEBHOOK_SIGNING_SECRET: reading.environment.webhookSigningSecret,
    },
  };
}
