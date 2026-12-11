import { useId } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { NutritionDayPhone } from './NutritionDayPhone';
import { PublicList, PublicListHeading } from './PublicList';

const WHAT_YOU_GET = [
  {
    leadIn: 'Simple, flexible meals.',
    text: "Built around foods you actually enjoy, so it's easier to stick with.",
  },
  {
    leadIn: 'Easy recipes.',
    text: 'Clear portions and steps, no complicated ingredients.',
  },
  {
    leadIn: 'Calories and macros made for you.',
    text: 'Calculated around your goals, so you know what supports your body and your training.',
  },
  {
    leadIn: 'More than a plan.',
    text: 'Learn what your body needs and why, so you build habits that last, not just a diet.',
  },
  {
    leadIn: 'A plan that adapts.',
    text: 'Reviewed every two weeks and adjusted to how you feel, so it keeps working for you.',
  },
];

export function Nutrition() {
  const headingId = useId();
  const prefersReducedMotion = useReducedMotion();

  return (
    <section
      data-parity-root="Nutrition"
      aria-labelledby={headingId}
      className="@container bg-surface-page pt-16 pb-12 lg:pt-20 lg:pb-16"
    >
      <motion.div
        initial={prefersReducedMotion ? false : { opacity: 0, y: 24 }}
        animate={prefersReducedMotion ? { opacity: 1, y: 0 } : undefined}
        whileInView={prefersReducedMotion ? undefined : { opacity: 1, y: 0 }}
        viewport={{ once: true, margin: '-80px' }}
        transition={{ duration: 0.6, ease: [0.25, 0.1, 0.25, 1] }}
        className="max-w-[1440px] mx-auto px-6 lg:px-24 grid lg:@min-[62rem]:grid-cols-12 lg:@min-[62rem]:gap-x-16 lg:@min-[62rem]:items-start motion-reduce:transform-none"
      >
        <h2
          id={headingId}
          className="text-3xl md:text-4xl lg:text-5xl font-serif font-medium text-foreground leading-display-snug text-center lg:text-left mb-8 lg:@min-[62rem]:mb-0 lg:@min-[62rem]:col-span-5"
        >
          Eating in tune with your body.
        </h2>

        <NutritionDayPhone />

        <div className="w-full max-w-xl mx-auto lg:mx-0 lg:max-w-none lg:@min-[62rem]:col-span-6 lg:@min-[62rem]:col-start-7 lg:@min-[62rem]:row-start-1 lg:@min-[62rem]:row-span-2">
          <PublicListHeading level="h3">What you get</PublicListHeading>
          <PublicList items={WHAT_YOU_GET} marker="tick" />
        </div>
      </motion.div>
    </section>
  );
}
