import type { WaitlistPresentation } from "../shared/waitlist-presentation";

export function WaitlistSpotsCounter(props: {
  waitlist: WaitlistPresentation;
}) {
  if (props.waitlist.mode === "unavailable") {
    return (
      <p className="text-center text-sm font-medium tracking-wide" role="alert">
        <span className="text-feedback-danger-on-inverted">
          We couldn't load waitlist availability right now. Please try again in
          a moment.
        </span>
      </p>
    );
  }

  if (props.waitlist.mode !== "open") {
    return null;
  }

  const { remaining } = props.waitlist.reducedPricingPlaces;

  return (
    <p
      className="text-center text-xs font-medium tracking-section-eyebrow text-text-inverted uppercase tabular-nums"
      data-parity="hero-spots-counter"
      role="status"
    >
      <span data-parity="hero-spots-count">{remaining}</span>{" "}
      {remaining === 1 ? "spot left" : "spots left"}
    </p>
  );
}
