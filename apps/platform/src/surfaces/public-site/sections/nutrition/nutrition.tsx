import {
  publicEase,
  publicSectionRevealViewport,
  useClientReducedMotionPreference,
} from "~/shared/design-system/motion";
import {
  PublicList,
  PublicListHeading,
} from "~/shared/design-system/primitives";
import { motion } from "motion/react";
import { useId } from "react";

import { NutritionPlate } from "./nutrition-plate";

const WHAT_YOU_GET = [
  {
    leadIn: "Simple, flexible meals.",
    text: "Built around foods you actually enjoy, so it's easier to stick with.",
  },
  {
    leadIn: "Easy recipes.",
    text: "Clear portions and steps, no complicated ingredients.",
  },
  {
    leadIn: "Calories and macros made for you.",
    text: "Calculated around your goals, so you know what supports your body and your training.",
  },
  {
    leadIn: "More than a plan.",
    text: "Learn what your body needs and why, so you build habits that last, not just a diet.",
  },
  {
    leadIn: "A plan that adapts.",
    text: "Reviewed every two weeks and adjusted to how you feel, so it keeps working for you.",
  },
] as const;

export function PublicNutrition() {
  const headingId = useId();
  const prefersReducedMotion = useClientReducedMotionPreference();

  return (
    <section
      aria-labelledby={headingId}
      className="@container bg-surface-page pt-16 pb-12 lg:pt-20 lg:pb-16"
      data-parity-root="Nutrition"
    >
      <motion.div
        animate={prefersReducedMotion ? { opacity: 1, y: 0 } : undefined}
        className="mx-auto grid max-w-stage px-6 motion-reduce:transform-none lg:@public-nutrition-columns:grid-cols-12 lg:items-start lg:@public-nutrition-columns:gap-x-16 lg:px-24"
        initial={prefersReducedMotion ? false : { opacity: 0, y: 24 }}
        transition={{ duration: 0.6, ease: publicEase }}
        viewport={publicSectionRevealViewport}
        whileInView={prefersReducedMotion ? undefined : { opacity: 1, y: 0 }}
      >
        <h2
          className="mb-8 text-center font-heading text-3xl leading-display-snug font-medium text-text-primary md:text-4xl lg:@public-nutrition-columns:col-span-5 lg:mb-0 lg:text-left lg:text-5xl"
          id={headingId}
        >
          Eating in tune with your body.
        </h2>

        <NutritionPlate className="mx-auto mb-10 h-auto w-full max-w-[280px] lg:@public-nutrition-columns:col-span-5 lg:@public-nutrition-columns:mx-0 lg:@public-nutrition-columns:-ml-3 lg:@public-nutrition-columns:mt-12 lg:@public-nutrition-columns:mb-0 lg:@public-nutrition-columns:max-w-[440px]" />

        <div className="mx-auto w-full max-w-xl lg:@public-nutrition-columns:col-span-6 lg:@public-nutrition-columns:col-start-7 lg:@public-nutrition-columns:row-span-2 lg:@public-nutrition-columns:row-start-1 lg:mx-0 lg:max-w-none">
          <PublicListHeading level="h3">What you get</PublicListHeading>
          <PublicList items={WHAT_YOU_GET} marker="tick" />
        </div>
      </motion.div>
    </section>
  );
}
