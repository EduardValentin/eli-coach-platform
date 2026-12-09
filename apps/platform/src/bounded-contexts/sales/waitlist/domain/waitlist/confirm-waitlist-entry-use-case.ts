import type { ClockPort } from "./clock-port";
import type { ConfirmationLinkTokenHasherPort } from "./confirmation-link-token-hasher-port";
import {
  confirmedOutcomeOf,
  type Waitlist,
  type WaitlistConfirmedOutcome,
} from "./waitlist";
import type {
  WaitlistEmailsPort,
  WaitlistOutcomeEmail,
} from "./waitlist-emails-port";
import type { WaitlistEntriesPort } from "./waitlist-entries-port";
import type { WaitlistIncidentsPort } from "./waitlist-incidents-port";

export type WaitlistEntryConfirmationOutcome = {
  state: WaitlistConfirmedOutcome | "invalid";
};

type ConfirmWaitlistEntryUseCaseOptions = {
  clockPort: ClockPort;
  confirmationLinkTokenHasherPort: ConfirmationLinkTokenHasherPort;
  waitlist: Waitlist;
  waitlistEmailsPort: WaitlistEmailsPort;
  waitlistEntriesPort: WaitlistEntriesPort;
  waitlistIncidentsPort: WaitlistIncidentsPort;
};

export class ConfirmWaitlistEntryUseCase {
  constructor(private readonly options: ConfirmWaitlistEntryUseCaseOptions) {}

  async execute(rawToken: string): Promise<WaitlistEntryConfirmationOutcome> {
    const confirmation = await this.options.waitlistEntriesPort.confirm({
      at: this.options.clockPort.now(),
      tokenSha256:
        this.options.confirmationLinkTokenHasherPort.sha256(rawToken),
    });

    if (confirmation.status === "invalid") {
      return { state: "invalid" };
    }

    if (confirmation.status === "confirmed") {
      this.sendOutcomeWithoutBlocking({
        email: confirmation.email,
        entryId: confirmation.entryId,
        offer: this.options.waitlist.offer,
        pricing: confirmation.pricing,
      });
    }

    return { state: confirmedOutcomeOf(confirmation.pricing) };
  }

  private sendOutcomeWithoutBlocking(message: WaitlistOutcomeEmail): void {
    void this.deliverOutcome(message);
  }

  private async deliverOutcome(message: WaitlistOutcomeEmail): Promise<void> {
    try {
      const delivery =
        await this.options.waitlistEmailsPort.sendOutcome(message);

      if (delivery === "rejected") {
        this.options.waitlistIncidentsPort.outcomeDeliveryFailed();
      }
    } catch {
      this.options.waitlistIncidentsPort.outcomeDeliveryFailed();
    }
  }
}
