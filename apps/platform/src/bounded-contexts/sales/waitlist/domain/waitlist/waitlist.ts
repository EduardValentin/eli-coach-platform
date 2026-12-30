type WaitlistOfferPlan = "all-bundles";

export type WaitlistOffer = {
  campaignSlug: string;
  plan: WaitlistOfferPlan;
};

export type WaitlistReducedPricingPlaces = {
  remaining: number;
  total: number;
};

export type WaitlistSnapshot = {
  enabled: boolean;
  offer: WaitlistOffer;
  reducedPricingPlaces: WaitlistReducedPricingPlaces | null;
};

export type WaitlistConsentVersions = {
  privacyPolicyVersion: string;
  marketingConsentVersion: string;
};

export type WaitlistAdSource = {
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  utmContent: string | null;
  utmTerm: string | null;
};

export type WaitlistSignupPricing = "reduced" | "regular";

export type WaitlistConfirmedOutcome = "reserved" | "regular";

export type WaitlistReducedPricing = "offered" | "not-offered";

export type PromoSignupStatus =
  "reduced-price" | "regular-price" | "not-confirmed";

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

  static confirmedOutcomeOf(
    pricing: WaitlistSignupPricing,
  ): WaitlistConfirmedOutcome {
    return pricing === "reduced" ? "reserved" : "regular";
  }

  static signupStatusOf(entry: {
    confirmedAt: Date | null;
    pricing: WaitlistSignupPricing;
  }): PromoSignupStatus {
    if (entry.confirmedAt === null) {
      return "not-confirmed";
    }

    return Waitlist.confirmedOutcomeOf(entry.pricing) === "reserved"
      ? "reduced-price"
      : "regular-price";
  }

  reducedPricingOffer(
    reducedPricingAllocationCount: number,
  ): WaitlistReducedPricing {
    const { remaining } = this.reducedPricingPlaces(
      reducedPricingAllocationCount,
    );

    return remaining > 0 ? "offered" : "not-offered";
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
