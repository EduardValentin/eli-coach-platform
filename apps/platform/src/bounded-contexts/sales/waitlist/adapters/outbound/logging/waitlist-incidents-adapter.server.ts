import type { WaitlistIncidentsPort } from "~/bounded-contexts/sales/waitlist/domain/waitlist";
import type { LoggerPort } from "~/shared/logging/logger-port.server";

export class WaitlistIncidentsAdapter implements WaitlistIncidentsPort {
  constructor(private readonly loggerPort: LoggerPort) {}

  confirmationDeliveryFailed() {
    this.loggerPort.error("Waitlist confirmation email failed.", {
      errorCategory: "waitlist_confirmation_failure",
    });
  }

  earlierLinksReplacementFailed() {
    this.loggerPort.error(
      "Waitlist earlier confirmation links were not replaced.",
      {
        errorCategory: "waitlist_link_replacement_failure",
      },
    );
  }

  outcomeDeliveryFailed() {
    this.loggerPort.error("Waitlist outcome email failed.", {
      errorCategory: "waitlist_outcome_failure",
    });
  }

  promoSignupsReadFailed() {
    this.loggerPort.error("Promo sign-ups read failed.", {
      errorCategory: "promo_signups_read_failure",
    });
  }

  waitlistModeReadFailed() {
    this.loggerPort.error("Waitlist mode feature flag read failed.", {
      errorCategory: "waitlist_mode_read_failure",
    });
  }
}
