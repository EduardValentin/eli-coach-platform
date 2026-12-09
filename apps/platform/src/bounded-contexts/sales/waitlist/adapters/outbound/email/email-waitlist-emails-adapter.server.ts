import { joinBasePath } from "~/shared/http/base-path";
import type {
  ProductEmailCommand,
  ProductEmailPort,
} from "~/shared/email/index.server";
import type {
  ClockPort,
  WaitlistConfirmationEmail,
  WaitlistEmailDelivery,
  WaitlistEmailsPort,
  WaitlistOutcomeEmail,
} from "~/bounded-contexts/sales/waitlist/domain/waitlist";
import { waitlistConfirmationPath } from "~/bounded-contexts/sales/waitlist/public/paths";

import { createWaitlistConfirmationEmailContent } from "./waitlist-confirmation-email.server";
import { createWaitlistOutcomeEmailContent } from "./waitlist-outcome-email.server";

export type EmailWaitlistEmailsOptions = {
  appBasePath: string;
  clockPort: ClockPort;
  contactEmail: string;
  privacyEmail: string;
  publicAppUrl: string;
};

export class EmailWaitlistEmailsAdapter implements WaitlistEmailsPort {
  constructor(
    private readonly productEmailPort: ProductEmailPort,
    private readonly options: EmailWaitlistEmailsOptions,
  ) {}

  async sendConfirmation(
    message: WaitlistConfirmationEmail,
  ): Promise<WaitlistEmailDelivery> {
    const content = createWaitlistConfirmationEmailContent({
      confirmationUrl: this.buildUrl(
        waitlistConfirmationPath(message.rawToken),
      ),
      contactEmail: this.options.contactEmail,
      currentYear: this.currentYear(),
      privacyEmail: this.options.privacyEmail,
      reducedPricing: message.reducedPricing,
    });

    return this.send({
      ...content,
      idempotencyKey: `waitlist-confirmation:${message.linkId}`,
      to: message.email,
    });
  }

  async sendOutcome(
    message: WaitlistOutcomeEmail,
  ): Promise<WaitlistEmailDelivery> {
    const content = createWaitlistOutcomeEmailContent({
      contactEmail: this.options.contactEmail,
      currentYear: this.currentYear(),
      offer: message.offer,
      pricing: message.pricing,
      privacyEmail: this.options.privacyEmail,
    });

    return this.send({
      ...content,
      idempotencyKey: `waitlist-outcome:${message.entryId}`,
      to: message.email,
    });
  }

  private async send(
    command: ProductEmailCommand,
  ): Promise<WaitlistEmailDelivery> {
    const result = await this.productEmailPort.send(command);

    switch (result.kind) {
      case "sent":
        return "sent";
      case "unconfirmed":
        return "unacknowledged";
      case "rejected":
        return "rejected";
    }
  }

  private currentYear(): number {
    return this.options.clockPort.now().getUTCFullYear();
  }

  private buildUrl(path: string): string {
    return new URL(
      joinBasePath(this.options.appBasePath, path),
      this.options.publicAppUrl,
    ).toString();
  }
}
