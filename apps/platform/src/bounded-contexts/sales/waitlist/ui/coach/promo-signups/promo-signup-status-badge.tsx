import { Badge } from "~/shared/design-system/primitives";

import type { PromoSignupStatus } from "~/bounded-contexts/sales/waitlist/public/coach-promo-signups";

import { PROMO_STATUS_LABELS } from "./promo-signup-listing";

const BADGE_TONES: Readonly<
  Record<PromoSignupStatus, "success" | "secondary" | "muted">
> = {
  "reduced-price": "success",
  "regular-price": "secondary",
  "not-confirmed": "muted",
};

export function PromoSignupStatusBadge({
  status,
}: {
  status: PromoSignupStatus;
}) {
  return (
    <Badge tone={BADGE_TONES[status]}>{PROMO_STATUS_LABELS[status]}</Badge>
  );
}
