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
    const [waitlistMode, reducedPricingAllocationCount] = await Promise.all([
      this.getWaitlistModeSafely(),
      this.getReducedPricingAllocationCountSafely(),
    ]);
    const enabled = waitlistMode === null || waitlistMode;
    const { offer } = this.options.waitlist;

    if (waitlistMode === null || reducedPricingAllocationCount === null) {
      return { availability: null, enabled, offer, reducedPricingPlaces: null };
    }

    return {
      availability: this.options.waitlist.availability(
        reducedPricingAllocationCount,
      ),
      enabled,
      offer,
      reducedPricingPlaces: this.options.waitlist.reducedPricingPlaces(
        reducedPricingAllocationCount,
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

  private async getReducedPricingAllocationCountSafely(): Promise<number | null> {
    try {
      return await this.options.waitlistEntriesPort.countReducedPricingAllocations({
        campaignSlug: this.options.waitlist.offer.campaignSlug,
      });
    } catch {
      return null;
    }
  }
}
