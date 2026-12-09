import { motion, useReducedMotion } from "motion/react";

export function WaitlistSpotsCounter(props: {
  placesRemaining: number | null;
}) {
  const shouldReduceMotion = useReducedMotion() === true;

  if (props.placesRemaining === null) {
    return (
      <p className="text-center text-sm font-medium tracking-wide" role="alert">
        <span className="text-feedback-danger-on-inverted">
          We couldn't load waitlist availability right now. Please try again in
          a moment.
        </span>
      </p>
    );
  }

  if (props.placesRemaining === 0) {
    return null;
  }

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
          key={props.placesRemaining}
          transition={{ duration: shouldReduceMotion ? 0 : 0.2 }}
        >
          {props.placesRemaining}
        </motion.span>{" "}
        {props.placesRemaining === 1 ? "spot left" : "spots left"}
      </span>
    </p>
  );
}
