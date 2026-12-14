import { createContext, type RouterContext } from "react-router";

import type { CoachPromoSignupsController } from "~/bounded-contexts/sales/waitlist/adapters/inbound/http/coach/coach-promo-signups-controller.server";
import type { WaitlistController } from "~/bounded-contexts/sales/waitlist/adapters/inbound/http/waitlist-controller.server";

export type WaitlistFeature = {
  coachPromoSignupsController: CoachPromoSignupsController;
  waitlistController: WaitlistController;
};

export const waitlistContext: RouterContext<WaitlistFeature> =
  createContext<WaitlistFeature>();
