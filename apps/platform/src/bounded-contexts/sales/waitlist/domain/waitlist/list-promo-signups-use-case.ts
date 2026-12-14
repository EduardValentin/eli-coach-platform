import type { PromoSignupRecord, PromoSignupsPort } from "./promo-signups-port";
import { Waitlist, type PromoSignupStatus } from "./waitlist";
import type { WaitlistIncidentsPort } from "./waitlist-incidents-port";

export type PromoSignup = {
  id: number;
  email: string;
  promo: { id: string; name: string };
  signedUpAt: Date;
  status: PromoSignupStatus;
};

export type PromoSignupListing =
  { status: "listed"; signups: PromoSignup[] } | { status: "unavailable" };

type ListPromoSignupsUseCaseOptions = {
  promoNameByCampaignSlug: Readonly<Record<string, string>>;
  promoSignupsPort: PromoSignupsPort;
  waitlistIncidentsPort: Pick<WaitlistIncidentsPort, "promoSignupsReadFailed">;
};

export class ListPromoSignupsUseCase {
  constructor(private readonly options: ListPromoSignupsUseCaseOptions) {}

  async execute(): Promise<PromoSignupListing> {
    try {
      const records = await this.options.promoSignupsPort.listPromoSignups();

      return {
        status: "listed",
        signups: records.map((record) => this.signupOf(record)),
      };
    } catch {
      this.options.waitlistIncidentsPort.promoSignupsReadFailed();

      return { status: "unavailable" };
    }
  }

  private signupOf(record: PromoSignupRecord): PromoSignup {
    return {
      id: record.id,
      email: record.email,
      promo: {
        id: record.campaignSlug,
        name:
          this.options.promoNameByCampaignSlug[record.campaignSlug] ??
          record.campaignSlug,
      },
      signedUpAt: record.createdAt,
      status: Waitlist.signupStatusOf(record),
    };
  }
}
