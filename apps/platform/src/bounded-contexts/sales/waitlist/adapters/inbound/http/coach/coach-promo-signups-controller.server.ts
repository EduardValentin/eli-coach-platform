import type { LoaderFunctionArgs } from "react-router";

import { accessContext } from "~/bounded-contexts/access/public/session";
import type {
  ListPromoSignupsUseCase,
  PromoSignup,
} from "~/bounded-contexts/sales/waitlist/domain/waitlist";
import {
  promoSignupRosterSchema,
  type PromoSignupRoster,
  type PromoSignupRow,
} from "~/bounded-contexts/sales/waitlist/public/coach-promo-signups";

type CoachPromoSignupsControllerOptions = {
  listPromoSignupsUseCase: ListPromoSignupsUseCase;
};

export class CoachPromoSignupsController {
  constructor(private readonly options: CoachPromoSignupsControllerOptions) {}

  async loadSignups(args: LoaderFunctionArgs): Promise<PromoSignupRoster> {
    args.context.get(accessContext).requirePortalAccess("COACH");

    const listing = await this.options.listPromoSignupsUseCase.execute();

    if (listing.status === "unavailable") {
      return promoSignupRosterSchema.parse({ signups: null });
    }

    return promoSignupRosterSchema.parse({
      signups: listing.signups.map(toRow),
    });
  }
}

function toRow(signup: PromoSignup): PromoSignupRow {
  return { ...signup, signedUpAt: signup.signedUpAt.toISOString() };
}
