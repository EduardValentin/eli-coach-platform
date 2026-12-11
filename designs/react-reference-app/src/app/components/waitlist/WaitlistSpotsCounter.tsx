import type { PrototypeReducedPricingPlacesRemaining } from '../../context/AppContext';

type WaitlistSpotsCounterProps = {
  placesRemaining: PrototypeReducedPricingPlacesRemaining;
};

export function WaitlistSpotsCounter({ placesRemaining }: WaitlistSpotsCounterProps) {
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
      className="text-center text-xs font-medium uppercase tracking-section-eyebrow tabular-nums text-surface-inverted-foreground"
      role="status"
      data-parity="hero-spots-counter"
    >
      <span data-parity="hero-spots-count">{placesRemaining}</span>{' '}
      {placesRemaining === 1 ? 'spot left' : 'spots left'}
    </p>
  );
}
