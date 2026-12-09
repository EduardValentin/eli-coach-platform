import type { ClockPort } from "./clock-port";
import type { ConfirmationLinkTokenHasherPort } from "./confirmation-link-token-hasher-port";
import type { ConfirmationLinkLookupPort } from "./confirmation-link-lookup-port";
import { FoundConfirmationLink } from "./found-confirmation-link";
import { Waitlist, type WaitlistConfirmedOutcome } from "./waitlist";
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
  confirmationLinkLookupPort: ConfirmationLinkLookupPort;
  confirmationLinkTokenHasherPort: ConfirmationLinkTokenHasherPort;
  waitlist: Waitlist;
  waitlistEmailsPort: WaitlistEmailsPort;
  waitlistEntriesPort: WaitlistEntriesPort;
  waitlistIncidentsPort: WaitlistIncidentsPort;
};

export class ConfirmWaitlistEntryUseCase {
  constructor(private readonly options: ConfirmWaitlistEntryUseCaseOptions) {}

  async execute(rawToken: string): Promise<WaitlistEntryConfirmationOutcome> {
    const now = this.options.clockPort.now();
    const found =
      await this.options.confirmationLinkLookupPort.findByTokenSha256(
        this.options.confirmationLinkTokenHasherPort.sha256(rawToken),
      );
    const meaning = FoundConfirmationLink.meaningOf(found, now);

    if (found === null || meaning === "invalid") {
      return { state: "invalid" };
    }

    if (meaning !== "ready") {
      return { state: meaning };
    }

    const confirmation = await this.options.waitlistEntriesPort.confirm({
      at: now,
      entryId: found.link.entryId,
    });

    if (confirmation.status === "not_found") {
      return { state: "invalid" };
    }

    if (confirmation.status === "confirmed") {
      this.sendOutcomeWithoutBlocking({
        email: confirmation.email,
        entryId: found.link.entryId,
        offer: this.options.waitlist.offer,
        pricing: confirmation.pricing,
      });
    }

    return { state: Waitlist.confirmedOutcomeOf(confirmation.pricing) };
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
