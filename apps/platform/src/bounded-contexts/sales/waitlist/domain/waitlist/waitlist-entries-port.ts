import type {
  WaitlistConsentVersions,
  WaitlistOffer,
  WaitlistSignupPricing,
} from "./waitlist";

export type WaitlistRegistration = {
  entryId: number;
  status: "registered" | "already_unconfirmed" | "already_confirmed";
};

export type WaitlistEntryConfirmation =
  | {
      status: "confirmed";
      email: string;
      entryId: number;
      pricing: WaitlistSignupPricing;
    }
  | { status: "already_confirmed"; pricing: WaitlistSignupPricing }
  | { status: "invalid" };

export interface WaitlistEntriesPort {
  countReducedPricingAllocations(options: {
    campaignSlug: string;
  }): Promise<number>;
  register(options: {
    consentVersions: WaitlistConsentVersions;
    normalizedEmail: string;
    offer: WaitlistOffer;
  }): Promise<WaitlistRegistration>;
  confirm(options: {
    at: Date;
    tokenSha256: string;
  }): Promise<WaitlistEntryConfirmation>;
}
