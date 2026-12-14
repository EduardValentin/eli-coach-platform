import { Badge } from "~/shared/design-system/primitives";

import type { PromoSignupStatus } from "~/bounded-contexts/sales/waitlist/public/coach-promo-signups";

import {
  PROMO_STATUS_BADGE_TONES,
  PROMO_STATUS_LABELS,
} from "./promo-signup-listing";

export function PromoSignupStatusBadge({
  status,
}: {
  status: PromoSignupStatus;
}) {
  return (
    <Badge tone={PROMO_STATUS_BADGE_TONES[status]}>
      {PROMO_STATUS_LABELS[status]}
    </Badge>
  );
}
