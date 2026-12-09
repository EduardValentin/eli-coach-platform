type WaitlistOfferPlan = "all-bundles";

export type WaitlistOffer = {
  campaignSlug: string;
  plan: WaitlistOfferPlan;
};

export type WaitlistAvailability = "available" | "closed";

export type WaitlistReducedPricingPlaces = {
  remaining: number;
  total: number;
};

export type WaitlistSnapshot = {
  enabled: boolean;
  offer: WaitlistOffer;
  availability: WaitlistAvailability | null;
  reducedPricingPlaces: WaitlistReducedPricingPlaces | null;
};

export type WaitlistConsentVersions = {
  privacyPolicyVersion: string;
  marketingConsentVersion: string;
};

export type WaitlistSignupPricing = "reduced" | "regular";

export type WaitlistConfirmedOutcome = "reserved" | "regular";

export function confirmedOutcomeOf(
  pricing: WaitlistSignupPricing,
): WaitlistConfirmedOutcome {
  return pricing === "reduced" ? "reserved" : "regular";
}

type WaitlistProps = {
  offer: WaitlistOffer;
};

export const WAITLIST_REDUCED_PRICING_CAP = 10;

export class Waitlist {
  readonly offer: WaitlistOffer;

  private constructor(props: WaitlistProps) {
    this.offer = props.offer;
  }

  static configure(props: WaitlistProps): Waitlist {
    return new Waitlist(props);
  }

  availability(reducedPricingAllocationCount: number): WaitlistAvailability {
    const { remaining } = this.reducedPricingPlaces(reducedPricingAllocationCount);

    return remaining === 0 ? "closed" : "available";
  }

  reducedPricingPlaces(
    reducedPricingAllocationCount: number,
  ): WaitlistReducedPricingPlaces {
    return {
      remaining: Math.max(
        WAITLIST_REDUCED_PRICING_CAP - reducedPricingAllocationCount,
        0,
      ),
      total: WAITLIST_REDUCED_PRICING_CAP,
    };
  }
}
