type WaitlistOfferPlan = "all-bundles";

export type WaitlistOffer = {
  campaignSlug: string;
  plan: WaitlistOfferPlan;
};

export type WaitlistAvailability = "available" | "limited" | "closed";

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

  availability(reducedPricingSignupCount: number): WaitlistAvailability {
    const { remaining } = this.reducedPricingPlaces(reducedPricingSignupCount);

    if (remaining === 0) {
      return "closed";
    }

    return remaining / WAITLIST_REDUCED_PRICING_CAP <= 0.2
      ? "limited"
      : "available";
  }

  reducedPricingPlaces(
    reducedPricingSignupCount: number,
  ): WaitlistReducedPricingPlaces {
    return {
      remaining: Math.max(
        WAITLIST_REDUCED_PRICING_CAP - reducedPricingSignupCount,
        0,
      ),
      total: WAITLIST_REDUCED_PRICING_CAP,
    };
  }
}
