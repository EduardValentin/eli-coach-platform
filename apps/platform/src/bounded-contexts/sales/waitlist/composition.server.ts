import type { DatabaseClient } from "~/shared/database";
import {
  PROMO_NAME_BY_CAMPAIGN_SLUG,
  type WaitlistConfig,
} from "~/bounded-contexts/sales/waitlist/config.server";
import type { PricingEligibilitySourceFacade } from "~/bounded-contexts/sales/waitlist/public/pricing-eligibility-source-facade";
import type { EmailAcceptancePort } from "~/bounded-contexts/sales/waitlist/domain/email-acceptance-port";
import type { FeatureFlagsFacade } from "~/bounded-contexts/operations/public/feature-flags-facade";
import {
  ConfirmWaitlistEntryUseCase,
  GetWaitlistUseCase,
  JoinWaitlistUseCase,
  ListPromoSignupsUseCase,
  ResolveConfirmationLinkUseCase,
  Waitlist,
  type ClockPort,
  type ConfirmationLinkTokenGeneratorPort,
  type ConfirmationLinkTokenHasherPort,
} from "~/bounded-contexts/sales/waitlist/domain/waitlist";
import type { BotVerifierPort } from "~/shared/submission-checks/bot-detection/index.server";
import type { ProductEmailPort } from "~/shared/email/index.server";

import { CoachPromoSignupsController } from "~/bounded-contexts/sales/waitlist/adapters/inbound/http/coach/coach-promo-signups-controller.server";
import { WaitlistController } from "~/bounded-contexts/sales/waitlist/adapters/inbound/http/waitlist-controller.server";
import { PostgresWaitlistRepository } from "~/bounded-contexts/sales/waitlist/adapters/outbound/persistence/postgres-waitlist-repository.server";
import { PostgresConfirmationLinksRepository } from "~/bounded-contexts/sales/waitlist/adapters/outbound/persistence/postgres-confirmation-links-repository.server";
import { EmailWaitlistEmailsAdapter } from "~/bounded-contexts/sales/waitlist/adapters/outbound/email/email-waitlist-emails-adapter.server";
import type { WaitlistFeature } from "~/bounded-contexts/sales/waitlist/adapters/inbound/http/context.server";
import type { LoggerPort } from "~/shared/logging/logger-port.server";
import { WaitlistIncidentsAdapter } from "~/bounded-contexts/sales/waitlist/adapters/outbound/logging/waitlist-incidents-adapter.server";
import { LegalConsentVersionsAdapter } from "~/bounded-contexts/sales/waitlist/adapters/outbound/legal/legal-consent-versions-adapter.server";
import { RandomConfirmationLinkIdsAdapter } from "~/bounded-contexts/sales/waitlist/adapters/outbound/persistence/random-confirmation-link-ids-adapter.server";
import { OperationsWaitlistModeAdapter } from "~/bounded-contexts/sales/waitlist/adapters/outbound/operations/operations-waitlist-mode-adapter.server";

type WaitlistComposition = {
  feature: WaitlistFeature;
  handles: { pricingEligibilitySourceFacade: PricingEligibilitySourceFacade };
};

type WaitlistFeatureHandles = {
  appBasePath: string;
  botVerifierPort: BotVerifierPort;
  clockPort: ClockPort;
  contactEmail: string;
  database: DatabaseClient;
  emailAcceptancePort: EmailAcceptancePort;
  featureFlagsFacade: FeatureFlagsFacade;
  linkTokens: {
    generator: ConfirmationLinkTokenGeneratorPort;
    hasher: ConfirmationLinkTokenHasherPort;
  };
  loggerPort: LoggerPort;
  privacyEmail: string;
  productEmailPort: ProductEmailPort;
  publicAppUrl: string;
  waitlist: WaitlistConfig;
};

export function composeWaitlistFeature(
  handles: WaitlistFeatureHandles,
): WaitlistComposition {
  const waitlistIncidentsAdapter = new WaitlistIncidentsAdapter(
    handles.loggerPort,
  );
  const waitlist = Waitlist.configure({
    offer: {
      plan: handles.waitlist.WAITLIST_ACTIVE_OFFER_PLAN,
      campaignSlug: handles.waitlist.WAITLIST_ACTIVE_CAMPAIGN_SLUG,
    },
  });
  const { clockPort } = handles;
  const postgresWaitlistRepository = new PostgresWaitlistRepository(
    handles.database,
  );
  const postgresConfirmationLinksRepository =
    new PostgresConfirmationLinksRepository(handles.database);
  const waitlistEmailsAdapter = new EmailWaitlistEmailsAdapter(
    handles.productEmailPort,
    {
      appBasePath: handles.appBasePath,
      clockPort,
      contactEmail: handles.contactEmail,
      privacyEmail: handles.privacyEmail,
      publicAppUrl: handles.publicAppUrl,
    },
  );

  return {
    feature: {
      coachPromoSignupsController: new CoachPromoSignupsController({
        listPromoSignupsUseCase: new ListPromoSignupsUseCase({
          promoNameByCampaignSlug: PROMO_NAME_BY_CAMPAIGN_SLUG,
          promoSignupsPort: postgresWaitlistRepository,
          waitlistIncidentsPort: waitlistIncidentsAdapter,
        }),
      }),
      waitlistController: new WaitlistController({
        botVerifierPort: handles.botVerifierPort,
        confirmWaitlistEntryUseCase: new ConfirmWaitlistEntryUseCase({
          clockPort,
          confirmationLinkLookupPort: postgresConfirmationLinksRepository,
          confirmationLinkTokenHasherPort: handles.linkTokens.hasher,
          waitlist,
          waitlistEmailsPort: waitlistEmailsAdapter,
          waitlistEntriesPort: postgresWaitlistRepository,
          waitlistIncidentsPort: waitlistIncidentsAdapter,
        }),
        getWaitlistUseCase: new GetWaitlistUseCase({
          waitlistIncidentsPort: waitlistIncidentsAdapter,
          waitlist,
          waitlistEntriesPort: postgresWaitlistRepository,
          waitlistModePort: new OperationsWaitlistModeAdapter(
            handles.featureFlagsFacade,
          ),
        }),
        joinWaitlistUseCase: new JoinWaitlistUseCase({
          clockPort,
          confirmationLinkIdsPort: new RandomConfirmationLinkIdsAdapter(),
          confirmationLinkTokenGeneratorPort: handles.linkTokens.generator,
          confirmationLinksPort: postgresConfirmationLinksRepository,
          consentVersionsPort: new LegalConsentVersionsAdapter(),
          emailAcceptancePort: handles.emailAcceptancePort,
          waitlist,
          waitlistEmailsPort: waitlistEmailsAdapter,
          waitlistEntriesPort: postgresWaitlistRepository,
          waitlistIncidentsPort: waitlistIncidentsAdapter,
        }),
        resolveConfirmationLinkUseCase: new ResolveConfirmationLinkUseCase({
          clockPort,
          confirmationLinkLookupPort: postgresConfirmationLinksRepository,
          confirmationLinkTokenHasherPort: handles.linkTokens.hasher,
        }),
      }),
    },
    handles: { pricingEligibilitySourceFacade: postgresWaitlistRepository },
  };
}
