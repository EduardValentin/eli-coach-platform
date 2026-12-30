import type {
  WaitlistAdSource,
  WaitlistConsentVersions,
  WaitlistOffer,
  WaitlistSignupPricing,
} from "./waitlist";

export type WaitlistRegistration = {
  entryId: number;
  status: "registered" | "already_unconfirmed" | "already_confirmed";
};

export type WaitlistEntryConfirmation =
  | { status: "confirmed"; email: string; pricing: WaitlistSignupPricing }
  | { status: "already_confirmed"; pricing: WaitlistSignupPricing }
  | { status: "not_found" };

export interface WaitlistEntriesPort {
  countReducedPricingAllocations(options: {
    campaignSlug: string;
  }): Promise<number>;
  register(options: {
    adSource: WaitlistAdSource;
    consentVersions: WaitlistConsentVersions;
    normalizedEmail: string;
    offer: WaitlistOffer;
  }): Promise<WaitlistRegistration>;
  confirm(options: {
    at: Date;
    entryId: number;
  }): Promise<WaitlistEntryConfirmation>;
}
