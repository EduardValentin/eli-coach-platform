import { SystemClockAdapter } from "~/shared/clock/system-clock-adapter";
import { createEmailAcceptance } from "~/shared/submission-checks/email-address";
import {
  createBotDetectionConfig,
  createBotVerifierAdapter,
} from "~/shared/submission-checks/bot-detection/index.server";
import { createProductEmailAdapter } from "~/shared/email/index.server";
import { createTokenGeneratorAdapter } from "~/shared/tokens/create-token-generator-adapter.server";
import { createTokenHasherAdapter } from "~/shared/tokens/create-token-hasher-adapter.server";

import {
  composeAccess,
  type AccessComposition,
} from "~/bounded-contexts/access/composition.server";
import {
  composeClients,
  type ClientsComposition,
} from "~/bounded-contexts/clients/composition.server";
import {
  composeLegal,
  type LegalComposition,
} from "~/bounded-contexts/legal/composition.server";
import {
  composeOperations,
  type OperationsComposition,
} from "~/bounded-contexts/operations/composition.server";
import {
  composePrograms,
  type ProgramsComposition,
} from "~/bounded-contexts/programs/composition.server";
import {
  composeSales,
  type SalesComposition,
} from "~/bounded-contexts/sales/composition.server";
import {
  composeScheduling,
  type SchedulingComposition,
} from "~/bounded-contexts/scheduling/composition.server";
import { resolveComingSoonMode } from "~/composition-root/coming-soon/config.server";
import { createPlatformDatabase } from "~/composition-root/database.server";
import { resolveEmailSubaddressPolicy } from "~/composition-root/email-subaddress-policy.server";
import { ConsoleLoggerAdapter } from "~/shared/logging/console-logger-adapter.server";
import {
  composePlatformFeature,
  type PlatformFeature,
} from "~/composition-root/platform-composition.server";
import {
  getRuntimeEnvironment,
  type RuntimeEnvironment,
} from "~/composition-root/runtime-environment";
import { EVOA_FITNESS_PRIVACY_EMAIL } from "~/shared/brand";
import { Sha256DocumentHasherAdapter } from "~/shared/documents/sha256-document-hasher-adapter.server";
import { startScheduledWork } from "~/shared/runtime/scheduled-work.server";
import { buildVisitorAnalyticsConfig } from "~/shared/visitor-analytics/visitor-analytics";

export type PlatformContainer = {
  access: AccessComposition;
  clients: ClientsComposition;
  closeDatabase: () => Promise<void>;
  legal: LegalComposition;
  operations: OperationsComposition;
  platform: PlatformFeature;
  programs: ProgramsComposition;
  sales: SalesComposition;
  scheduling: SchedulingComposition;
  startScheduledWork: () => void;
};

let platformContainer: PlatformContainer | null = null;
let scheduledWorkStarted = false;

export function createPlatformContainer(options: {
  runtimeEnvironment: RuntimeEnvironment;
}): PlatformContainer {
  const environment = options.runtimeEnvironment;
  const database = createPlatformDatabase({ runtimeEnvironment: environment });
  const systemClockAdapter = new SystemClockAdapter();
  const consoleLoggerAdapter = new ConsoleLoggerAdapter();
  const botDetection = createBotDetectionConfig(environment);
  const botVerifierPort = createBotVerifierAdapter(environment);
  const productEmailPort = createProductEmailAdapter(environment);
  const emailAcceptance = createEmailAcceptance(
    resolveEmailSubaddressPolicy(environment),
  );
  const linkTokens = {
    generator: createTokenGeneratorAdapter(),
    hasher: createTokenHasherAdapter(),
  };
  const operations = composeOperations({
    appBasePath: environment.APP_BASE_PATH,
    database: database.client,
    featureFlagsConfig: environment,
  });
  const legal = composeLegal({
    documentHasherPort: new Sha256DocumentHasherAdapter(),
  });
  const access = composeAccess({
    bootstrapCoachAuthSubjectId: environment.BOOTSTRAP_COACH_AUTH_SUBJECT_ID,
    clerkWebhookSigningSecret: environment.CLERK_WEBHOOK_SIGNING_SECRET,
    clockPort: systemClockAdapter,
    contactEmail: environment.PRODUCT_EMAIL_REPLY_TO,
    database: database.client,
    identityConfig: environment,
    linkTokens,
    loggerPort: consoleLoggerAdapter,
    portal: {
      appBasePath: environment.APP_BASE_PATH,
      publicAppUrl: environment.PUBLIC_APP_URL,
      signInUrl: environment.CLERK_SIGN_IN_URL,
    },
    productEmailPort,
  });
  const scheduling = composeScheduling({
    appBasePath: environment.APP_BASE_PATH,
    assessmentCallsConfig: environment,
    botDetection,
    botVerifierPort,
    clockPort: systemClockAdapter,
    contactEmail: environment.PRODUCT_EMAIL_REPLY_TO,
    database: database.client,
    emailAcceptancePort: emailAcceptance,
    featureFlagsFacade: operations.facades.featureFlagsFacade,
    loggerPort: consoleLoggerAdapter,
    productEmailPort,
    publicAppUrl: environment.PUBLIC_APP_URL,
  });
  const clients = composeClients({
    accountInvitationsFacade: access.facades.accountInvitationsFacade,
    appBasePath: environment.APP_BASE_PATH,
    clientCallsFacade: scheduling.facades.clientCallsFacade,
    clientFilesConfig: environment,
    clockPort: systemClockAdapter,
    coachEmail: environment.ASSESSMENT_CALL_COACH_EMAIL,
    coachTimeFacade: scheduling.facades.coachTimeFacade,
    contactEmail: environment.PRODUCT_EMAIL_REPLY_TO,
    database: database.client,
    documentPagesWorkerUrl: pdfPagesWorkerUrl(),
    loggerPort: consoleLoggerAdapter,
    meetingRoomFacade: scheduling.facades.meetingRoomFacade,
    openSlotsFacade: scheduling.facades.openSlotsFacade,
    productEmailPort,
    publicAppUrl: environment.PUBLIC_APP_URL,
  });
  const sales = composeSales({
    admissionsFacade: clients.facades.admissionsFacade,
    apiKeyAccountsFacade: access.facades.apiKeyAccountsFacade,
    appBasePath: environment.APP_BASE_PATH,
    botVerifierPort,
    clientLookupFacade: clients.facades.clientLookupFacade,
    clientProfileFacade: clients.facades.clientProfileFacade,
    clockPort: systemClockAdapter,
    coachEmail: environment.ASSESSMENT_CALL_COACH_EMAIL,
    coachingPeriodsFacade: clients.facades.coachingPeriodsFacade,
    contactEmail: environment.PRODUCT_EMAIL_REPLY_TO,
    database: database.client,
    emailAcceptancePort: emailAcceptance,
    endedCallsFacade: scheduling.facades.endedCallsFacade,
    featureFlagsFacade: operations.facades.featureFlagsFacade,
    linkTokens,
    loggerPort: consoleLoggerAdapter,
    paymentsConfig: environment,
    privacyEmail: EVOA_FITNESS_PRIVACY_EMAIL,
    productEmailPort,
    publicAppUrl: environment.PUBLIC_APP_URL,
    storeAssetRoot: environment.STORE_ASSET_ROOT,
    termsFacade: legal.facades.terms,
    waitlist: environment,
  });
  const programs = composePrograms({
    appBasePath: environment.APP_BASE_PATH,
    clientBellFacade: clients.facades.clientBellFacade,
    clientCoachingFacade: clients.facades.clientCoachingFacade,
    clientLookupFacade: clients.facades.clientLookupFacade,
    clientMediaConfig: environment,
    clockPort: systemClockAdapter,
    coachBellFacade: clients.facades.coachBellFacade,
    coachEmail: environment.ASSESSMENT_CALL_COACH_EMAIL,
    coachingEndedFacade: sales.facades.coachingEndedFacade,
    contactEmail: environment.PRODUCT_EMAIL_REPLY_TO,
    database: database.client,
    exerciseVideosConfig: environment,
    loggerPort: consoleLoggerAdapter,
    openSlotsFacade: scheduling.facades.openSlotsFacade,
    paidPeriodFacade: sales.facades.paidPeriodFacade,
    productEmailPort,
    programWorkStartFacade: sales.facades.programWorkStartFacade,
    publicAppUrl: environment.PUBLIC_APP_URL,
    recipePhotosConfig: environment,
    weeklyCheckInCallsFacade: clients.facades.weeklyCheckInCallsFacade,
  });
  const platform = composePlatformFeature({
    app: environment,
    botDetection,
    comingSoonMode: resolveComingSoonMode(environment),
    version: process.env.GIT_SHA ?? "dev",
    visitorAnalytics: buildVisitorAnalyticsConfig({
      websiteId: environment.VISITOR_ANALYTICS_WEBSITE_ID,
      appBasePath: environment.APP_BASE_PATH,
    }),
    visitorAnalyticsDashboardOrigin:
      environment.VISITOR_ANALYTICS_DASHBOARD_ORIGIN,
  });

  return {
    access,
    clients,
    closeDatabase: () => database.close(),
    legal,
    operations,
    platform,
    programs,
    sales,
    scheduling,
    startScheduledWork: () => {
      for (const work of programs.scheduledWork) {
        startScheduledWork(work, {
          loggerPort: consoleLoggerAdapter,
          clockPort: systemClockAdapter,
          scheduledWorkRunsPort: operations.facades.scheduledWorkRunsFacade,
        });
      }
    },
  };
}

export function getPlatformContainer(): PlatformContainer {
  platformContainer ??= createPlatformContainer({
    runtimeEnvironment: getRuntimeEnvironment(),
  });

  return platformContainer;
}

export function startedPlatformContainer(): PlatformContainer {
  const container = getPlatformContainer();

  if (!scheduledWorkStarted) {
    scheduledWorkStarted = true;
    container.startScheduledWork();
  }

  return container;
}

function pdfPagesWorkerUrl(): URL {
  return import.meta.env.DEV
    ? new URL("../shared/documents/pdf-pages-worker.server.ts", import.meta.url)
    : new URL("./pdf-pages-worker.js", import.meta.url);
}
