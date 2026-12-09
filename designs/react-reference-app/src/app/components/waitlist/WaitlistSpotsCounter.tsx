import { motion, useReducedMotion } from 'motion/react';
import type { PrototypeReducedPricingPlacesRemaining } from '../../context/AppContext';

type WaitlistSpotsCounterProps = {
  placesRemaining: PrototypeReducedPricingPlacesRemaining;
};

export function WaitlistSpotsCounter({ placesRemaining }: WaitlistSpotsCounterProps) {
  const shouldReduceMotion = useReducedMotion() === true;

  if (placesRemaining === null) {
    return (
      <p className="text-center text-sm font-medium tracking-wide" role="alert">
        <span className="text-destructive-on-inverted">
          We couldn't load waitlist availability right now. Please try again in a moment.
        </span>
      </p>
    );
  }

  if (placesRemaining === 0) {
    return null;
  }

  return (
    <p
      className="flex items-center justify-center gap-2 text-center text-sm font-medium tracking-wide tabular-nums"
      role="status"
      data-parity="hero-spots-counter"
    >
      <span aria-hidden="true" className="size-2 rounded-full bg-brand-on-inverted" />
      <span className="text-surface-inverted-foreground/80">
        <motion.span
          key={placesRemaining}
          data-parity="hero-spots-count"
          className="font-semibold text-surface-inverted-foreground"
          initial={shouldReduceMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: shouldReduceMotion ? 0 : 0.2 }}
        >
          {placesRemaining}
        </motion.span>{' '}
        {placesRemaining === 1 ? 'spot left' : 'spots left'}
      </span>
    </p>
  );
}
