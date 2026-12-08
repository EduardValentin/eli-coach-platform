import type { Waitlist, WaitlistSnapshot } from "./waitlist";
import type { WaitlistEntriesPort } from "./waitlist-entries-port";
import type { WaitlistIncidentsPort } from "./waitlist-incidents-port";
import type { WaitlistModePort } from "./waitlist-mode-port";

type GetWaitlistUseCaseOptions = {
  waitlistIncidentsPort: WaitlistIncidentsPort;
  waitlist: Waitlist;
  waitlistEntriesPort: WaitlistEntriesPort;
  waitlistModePort: WaitlistModePort;
};

export class GetWaitlistUseCase {
  constructor(private readonly options: GetWaitlistUseCaseOptions) {}

  async execute(): Promise<WaitlistSnapshot> {
    const [waitlistMode, reducedPricingSignupCount] = await Promise.all([
      this.getWaitlistModeSafely(),
      this.getReducedPricingSignupCountSafely(),
    ]);
    const enabled = waitlistMode === null || waitlistMode;
    const { offer } = this.options.waitlist;

    if (waitlistMode === null || reducedPricingSignupCount === null) {
      return { availability: null, enabled, offer, reducedPricingPlaces: null };
    }

    return {
      availability: this.options.waitlist.availability(
        reducedPricingSignupCount,
      ),
      enabled,
      offer,
      reducedPricingPlaces: this.options.waitlist.reducedPricingPlaces(
        reducedPricingSignupCount,
      ),
    };
  }

  private async getWaitlistModeSafely(): Promise<boolean | null> {
    try {
      return await this.options.waitlistModePort.isEnabled();
    } catch {
      this.options.waitlistIncidentsPort.waitlistModeReadFailed();

      return null;
    }
  }

  private async getReducedPricingSignupCountSafely(): Promise<number | null> {
    try {
      return await this.options.waitlistEntriesPort.countReducedPricingSignups({
        campaignSlug: this.options.waitlist.offer.campaignSlug,
      });
    } catch {
      return null;
    }
  }
}
