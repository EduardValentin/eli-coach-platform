import type { PromoSignup } from '../domain/promoSignups';
import { SIMULATED_LATENCY_MS } from './assessmentCallService';
import { SAMPLE_PROMO_SIGNUPS } from './promoSignupSamples';

export const PROTOTYPE_PROMO_SIGNUPS = [
  'seeded',
  'empty',
  'unavailable',
] as const;
export type PrototypePromoSignups = (typeof PROTOTYPE_PROMO_SIGNUPS)[number];

export async function listPromoSignups(
  outcome: PrototypePromoSignups,
): Promise<PromoSignup[]> {
  await new Promise((resolve) => setTimeout(resolve, SIMULATED_LATENCY_MS));

  if (outcome === 'unavailable') {
    throw new Error('Promo sign-ups could not be loaded.');
  }

  return outcome === 'seeded' ? [...SAMPLE_PROMO_SIGNUPS] : [];
}
