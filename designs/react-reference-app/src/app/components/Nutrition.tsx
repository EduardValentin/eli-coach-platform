import { useId } from 'react';
import { motion } from 'motion/react';

const WHAT_YOU_GET = [
  {
    leadIn: 'Simple, flexible meals.',
    rest: "Built around foods you actually enjoy, so it's easier to stick with.",
  },
  {
    leadIn: 'Easy recipes.',
    rest: 'Clear portions and steps, no complicated ingredients.',
  },
  {
    leadIn: 'Calories and macros made for you.',
    rest: 'Calculated around your goals, so you know what supports your body and your training.',
  },
  {
    leadIn: 'More than a plan.',
    rest: 'Learn what your body needs and why, so you build habits that last, not just a diet.',
  },
  {
    leadIn: 'A plan that adapts.',
    rest: 'Reviewed every two weeks and adjusted to how you feel, so it keeps working for you.',
  },
];

export function Nutrition() {
  const headingId = useId();

  return (
    <section
      data-parity-root="Nutrition"
      aria-labelledby={headingId}
      className="@container bg-surface-page pt-16 pb-12 lg:pt-20 lg:pb-16"
    >
      <motion.div
        initial={{ opacity: 0, y: 24 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: '-80px' }}
        transition={{ duration: 0.6, ease: [0.25, 0.1, 0.25, 1] }}
        className="max-w-[1440px] mx-auto px-6 lg:px-24 grid lg:@min-[62rem]:grid-cols-12 lg:gap-16 lg:items-start motion-reduce:transform-none"
      >
        <h2
          id={headingId}
          className="text-3xl md:text-4xl lg:text-5xl font-serif font-medium text-foreground leading-display-snug text-center lg:text-left mb-10 lg:mb-0 lg:@min-[62rem]:col-span-5"
        >
          Eating in tune with your body.
        </h2>

        <div className="w-full max-w-xl mx-auto lg:mx-0 lg:max-w-none lg:@min-[62rem]:col-span-6 lg:@min-[62rem]:col-start-7">
          <h3 className="text-xl md:text-2xl font-serif font-medium text-foreground mb-4">
            What you get
          </h3>
          <ul className="border-t border-border-subtle divide-y divide-border-subtle">
            {WHAT_YOU_GET.map(({ leadIn, rest }) => (
              <li key={leadIn} className="py-5">
                <strong className="block text-lg font-semibold text-foreground">{leadIn}</strong>
                <span className="block mt-1 text-base text-copy-muted leading-relaxed">{rest}</span>
              </li>
            ))}
          </ul>
        </div>
      </motion.div>
    </section>
  );
}
