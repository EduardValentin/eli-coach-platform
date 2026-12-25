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

import { AppPreviewPhone } from "../app-preview/app-preview-phone";
import { NutritionDayScreen } from "../app-preview/nutrition-day-screen";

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
  const reveal = {
    animate: prefersReducedMotion ? { opacity: 1, y: 0 } : undefined,
    initial: prefersReducedMotion ? false : { opacity: 0, y: 24 },
    transition: { duration: 0.6, ease: publicEase },
    viewport: publicSectionRevealViewport,
    whileInView: prefersReducedMotion ? undefined : { opacity: 1, y: 0 },
  } as const;

  return (
    <section
      aria-labelledby={headingId}
      className="@container bg-surface-page pt-16 pb-12 lg:pt-20 lg:pb-16"
      data-visitor-section="Nutrition"
    >
      <div className="mx-auto grid max-w-stage px-6 lg:@public-nutrition-columns:grid-cols-12 lg:items-start lg:@public-nutrition-columns:gap-x-16 lg:px-24">
        <motion.h2
          {...reveal}
          className="mb-8 text-center font-heading text-3xl leading-display-snug font-medium text-text-primary md:text-4xl lg:@public-nutrition-columns:col-span-5 lg:mb-0 lg:text-left lg:text-5xl motion-reduce:transform-none"
          id={headingId}
        >
          Eating in tune with your body.
        </motion.h2>

        <AppPreviewPhone className="mx-auto mb-10 lg:@public-nutrition-columns:col-span-5 lg:@public-nutrition-columns:mx-0 lg:@public-nutrition-columns:mt-12 lg:@public-nutrition-columns:mb-0">
          <NutritionDayScreen />
        </AppPreviewPhone>

        <motion.div
          {...reveal}
          className="mx-auto w-full max-w-xl lg:@public-nutrition-columns:col-span-6 lg:@public-nutrition-columns:col-start-7 lg:@public-nutrition-columns:row-span-2 lg:@public-nutrition-columns:row-start-1 lg:mx-0 lg:max-w-none motion-reduce:transform-none"
        >
          <PublicListHeading level="h3">What you get</PublicListHeading>
          <PublicList items={WHAT_YOU_GET} marker="tick" />
        </motion.div>
      </div>
    </section>
  );
}
