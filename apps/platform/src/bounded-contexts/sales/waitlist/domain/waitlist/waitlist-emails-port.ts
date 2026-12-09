import type {
  WaitlistOffer,
  WaitlistReducedPricing,
  WaitlistSignupPricing,
} from "./waitlist";

export type WaitlistEmailDelivery = "sent" | "unacknowledged" | "rejected";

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
