import type { EmailAcceptancePort } from "../email-acceptance-port";

import type { ClockPort } from "./clock-port";
import type { ConfirmationLink } from "./confirmation-link";
import type { ConfirmationLinkIdsPort } from "./confirmation-link-ids-port";
import type { ConfirmationLinkTokenGeneratorPort } from "./confirmation-link-token-generator-port";
import type { ConfirmationLinksPort } from "./confirmation-links-port";
import type { ConsentVersionsPort } from "./consent-versions-port";
import type {
  Waitlist,
  WaitlistAdSource,
  WaitlistReducedPricing,
} from "./waitlist";
import type { WaitlistEmailsPort } from "./waitlist-emails-port";
import type { WaitlistEntriesPort } from "./waitlist-entries-port";
import type { WaitlistIncidentsPort } from "./waitlist-incidents-port";

export type JoinWaitlistCommand = {
  adSource: WaitlistAdSource;
  email: string;
};

export type JoinWaitlistResult = {
  status: "registered" | "already_registered" | "subaddress_refused";
};

type ConfirmationDelivery = {
  email: string;
  link: ConfirmationLink;
  rawToken: string;
};

type JoinWaitlistUseCaseOptions = {
  clockPort: ClockPort;
  confirmationLinkIdsPort: ConfirmationLinkIdsPort;
  confirmationLinkTokenGeneratorPort: ConfirmationLinkTokenGeneratorPort;
  confirmationLinksPort: ConfirmationLinksPort;
  consentVersionsPort: ConsentVersionsPort;
  emailAcceptancePort: EmailAcceptancePort;
  waitlist: Waitlist;
  waitlistEmailsPort: WaitlistEmailsPort;
  waitlistEntriesPort: WaitlistEntriesPort;
  waitlistIncidentsPort: WaitlistIncidentsPort;
};

export class JoinWaitlistUseCase {
  constructor(private readonly options: JoinWaitlistUseCaseOptions) {}

  async execute(command: JoinWaitlistCommand): Promise<JoinWaitlistResult> {
    const normalizedEmail = this.options.emailAcceptancePort.normalize(
      command.email,
    );

    if (!this.options.emailAcceptancePort.accepts(normalizedEmail)) {
      return { status: "subaddress_refused" };
    }

    const registration = await this.options.waitlistEntriesPort.register({
      adSource: command.adSource,
      consentVersions: this.options.consentVersionsPort.current(),
      normalizedEmail,
      offer: this.options.waitlist.offer,
    });

    if (registration.status === "already_confirmed") {
      return { status: "already_registered" };
    }

    const token = this.options.confirmationLinkTokenGeneratorPort.create();
    const issue = await this.options.confirmationLinksPort.issue({
      at: this.options.clockPort.now(),
      entryId: registration.entryId,
      id: this.options.confirmationLinkIdsPort.generate(),
      tokenSha256: token.sha256,
    });

    if (issue.status === "issued") {
      this.sendConfirmationWithoutBlocking({
        email: normalizedEmail,
        link: issue.link,
        rawToken: token.rawToken,
      });
    }

    return {
      status:
        registration.status === "registered"
          ? "registered"
          : "already_registered",
    };
  }

  private sendConfirmationWithoutBlocking(
    delivery: ConfirmationDelivery,
  ): void {
    void this.deliverConfirmation(delivery).catch(() => {
      this.options.waitlistIncidentsPort.confirmationDeliveryFailed();
    });
  }

  private async deliverConfirmation(
    delivery: ConfirmationDelivery,
  ): Promise<void> {
    if ((await this.sendConfirmation(delivery)) === "delivered") {
      await this.replaceEarlierLinks(delivery.link);

      return;
    }

    await this.options.confirmationLinksPort.markUndelivered(delivery.link);
    this.options.waitlistIncidentsPort.confirmationDeliveryFailed();
  }

  private async replaceEarlierLinks(link: ConfirmationLink): Promise<void> {
    try {
      await this.options.confirmationLinksPort.replaceEarlierLinks(link);
    } catch {
      this.options.waitlistIncidentsPort.earlierLinksReplacementFailed();
    }
  }

  private async sendConfirmation(
    delivery: ConfirmationDelivery,
  ): Promise<"delivered" | "failed"> {
    try {
      const result = await this.options.waitlistEmailsPort.sendConfirmation({
        email: delivery.email,
        linkId: delivery.link.id,
        rawToken: delivery.rawToken,
        reducedPricing: await this.reducedPricingOnOffer(),
      });

      return result === "sent" ? "delivered" : "failed";
    } catch {
      return "failed";
    }
  }

  private async reducedPricingOnOffer(): Promise<WaitlistReducedPricing> {
    const { offer } = this.options.waitlist;
    const reducedPricingAllocationCount =
      await this.options.waitlistEntriesPort.countReducedPricingAllocations({
        campaignSlug: offer.campaignSlug,
      });

    return this.options.waitlist.reducedPricingOffer(
      reducedPricingAllocationCount,
    );
  }
}
