import type { WaitlistSignupPricing } from "./waitlist";

export type PromoSignupRecord = {
  id: number;
  email: string;
  campaignSlug: string;
  createdAt: Date;
  confirmedAt: Date | null;
  pricing: WaitlistSignupPricing;
};

export interface PromoSignupsPort {
  listPromoSignups(): Promise<PromoSignupRecord[]>;
}
