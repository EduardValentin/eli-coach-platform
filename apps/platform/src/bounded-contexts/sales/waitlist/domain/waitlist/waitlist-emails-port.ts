import type { WaitlistOffer, WaitlistSignupPricing } from "./waitlist";

export type WaitlistReducedPricing = "offered" | "not-offered";

export type WaitlistEmailDelivery = "sent" | "unconfirmed" | "rejected";

export type WaitlistConfirmationEmail = {
  email: string;
  linkId: string;
  rawToken: string;
  reducedPricing: WaitlistReducedPricing;
};

export type WaitlistOutcomeEmail = {
  email: string;
  entryId: number;
  offer: WaitlistOffer;
  pricing: WaitlistSignupPricing;
};

export interface WaitlistEmailsPort {
  sendConfirmation(
    message: WaitlistConfirmationEmail,
  ): Promise<WaitlistEmailDelivery>;
  sendOutcome(message: WaitlistOutcomeEmail): Promise<WaitlistEmailDelivery>;
}
