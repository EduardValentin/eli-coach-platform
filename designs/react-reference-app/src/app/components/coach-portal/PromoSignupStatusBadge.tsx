import type { ComponentProps } from 'react';
import {
  PROMO_STATUS_LABELS,
  type PromoSignupStatus,
} from '../../domain/promoSignups';
import { Badge } from '../ui/badge';

type BadgeTone = ComponentProps<typeof Badge>['tone'];

const BADGE_TONES: Record<PromoSignupStatus, BadgeTone> = {
  'reduced-price': 'success',
  'regular-price': 'secondary',
  'not-confirmed': 'muted',
};

export function PromoSignupStatusBadge({
  status,
}: {
  status: PromoSignupStatus;
}) {
  return <Badge tone={BADGE_TONES[status]}>{PROMO_STATUS_LABELS[status]}</Badge>;
}
