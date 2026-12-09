import { motion, useReducedMotion } from "motion/react";

import type { WaitlistPresentation } from "../shared/waitlist-presentation";

export function WaitlistSpotsCounter(props: {
  waitlist: WaitlistPresentation;
}) {
  const shouldReduceMotion = useReducedMotion() === true;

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
      className="flex items-center justify-center gap-2 text-center text-sm font-medium tracking-wide tabular-nums"
      data-parity="hero-spots-counter"
      role="status"
    >
      <span
        aria-hidden="true"
        className="size-2 rounded-full bg-brand-primary-on-inverted"
      />
      <span className="text-text-inverted/80">
        <motion.span
          animate={{ opacity: 1 }}
          className="font-semibold text-text-inverted"
          data-parity="hero-spots-count"
          initial={shouldReduceMotion ? false : { opacity: 0 }}
          key={remaining}
          transition={{ duration: shouldReduceMotion ? 0 : 0.2 }}
        >
          {remaining}
        </motion.span>{" "}
        {remaining === 1 ? "spot left" : "spots left"}
      </span>
    </p>
  );
}
