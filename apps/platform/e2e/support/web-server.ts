import { emailCaptureUrl } from "./email-capture";
import {
  MISSING_E2E_ENVIRONMENT_FILE,
  hasE2eEnvironmentFile,
  loadE2eEnvironment,
} from "./env";
import {
  readStripeTestEnvironment,
  type StripeTestEnvironmentReading,
} from "./stripe-environment";
import { storageFoldersOf, type WorkerSlot } from "./worker-slots";

export type WebServerLaunch = {
  command: string;
  env: Record<string, string>;
};

export const MISSING_RUN_ENVIRONMENT =
  "The e2e suite was started without its run environment. Start it with pnpm test:e2e.";

const REPORT_ENVIRONMENT_PROBLEM_COMMAND =
  'node -e "console.error(process.env.E2E_ENVIRONMENT_PROBLEM); process.exit(1)"';

export function readWebServerEnvironment(): StripeTestEnvironmentReading {
  if (!hasE2eEnvironmentFile()) {
    return { problem: MISSING_E2E_ENVIRONMENT_FILE };
  }

  loadE2eEnvironment();
  return readStripeTestEnvironment();
}

export function problemReportLaunch(problem: string): WebServerLaunch {
  return {
    command: REPORT_ENVIRONMENT_PROBLEM_COMMAND,
    env: { E2E_ENVIRONMENT_PROBLEM: problem },
  };
}

export function webServerLaunchFor(
  reading: StripeTestEnvironmentReading,
  slot: WorkerSlot,
): WebServerLaunch {
  if ("problem" in reading) {
    return problemReportLaunch(reading.problem);
  }

  const folders = storageFoldersOf(slot);

  return {
    command: `node ./node_modules/@react-router/dev/bin.cjs dev . --config e2e/vite.config.ts --host localhost --port ${slot.appPort} --strictPort`,
    env: {
      ASSESSMENT_CALL_COACH_EMAIL: slot.coachNotificationEmail,
      CLIENT_MEDIA_ROOT: folders.clientMedia,
      CLIENT_RESOURCE_ROOT: folders.clientResources,
      DATABASE_NAME: slot.databaseName,
      E2E_SERVER_CLOCK_FILE: slot.serverClockFile,
      EXERCISE_VIDEO_ROOT: folders.exerciseVideos,
      IDENTITY_PROVIDER: "clerk",
      PAYMENTS_PROVIDER: "stripe",
      PRODUCT_EMAIL_PROVIDER: "resend",
      PUBLIC_APP_URL: slot.appUrl,
      RECIPE_PHOTO_ROOT: folders.recipePhotos,
      RESEND_API_KEY: "re_e2e_email_capture",
      RESEND_BASE_URL: emailCaptureUrl(),
      STORE_ASSET_ROOT: folders.storeAssets,
      STRIPE_SECRET_KEY: reading.environment.secretKey,
      STRIPE_WEBHOOK_SIGNING_SECRET: reading.environment.webhookSigningSecret,
    },
  };
}
