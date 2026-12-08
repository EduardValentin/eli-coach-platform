import { useRef } from 'react';
import { Link } from 'react-router';
import { motion, useScroll, useTransform, useInView } from 'motion/react';
import { buttonVariants } from './ui/button';
import { useAppState } from '../context/AppContext';
import { WaitlistEmailForm } from './waitlist/WaitlistEmailForm';
import { WaitlistAvailabilityStatus } from './waitlist/WaitlistAvailabilityStatus';
import { LegalNav } from './legal/LegalNav';

export function FooterCTA() {
  const sectionRef = useRef<HTMLElement>(null);
  const textRef = useRef<HTMLDivElement>(null);
  const isTextInView = useInView(textRef, { once: true, amount: 0.2 });
  const { appState } = useAppState();
  const isClosed = appState.waitlistAvailability === 'closed';
  const isUnavailable = appState.waitlistAvailability === null;

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start end', 'end end'],
  });

  // Sheet slides up with scroll — clamp manually to prevent overshoot
  const sheetY = useTransform(scrollYProgress, (v) => {
    const progress = Math.min(v / 0.7, 1);
    return 140 * (1 - progress);
  });
  const sheetScale = useTransform(scrollYProgress, (v) => {
    const progress = Math.min(v / 0.7, 1);
    return 0.97 + 0.03 * progress;
  });

  return (
    <section ref={sectionRef} aria-label="Start your next step" data-parity-root="FooterCTA" className="relative -mt-10 z-10 text-foreground">
      <motion.div
        data-parity="footer-sheet"
        style={{ y: sheetY, scale: sheetScale }}
        className="bg-surface-brand-soft rounded-t-phone-frame shadow-public-footer-cta-sheet pt-28 pb-10 px-6 text-center"
      >
        <motion.div
          ref={textRef}
          initial={{ opacity: 0, y: 40 }}
          animate={isTextInView ? { opacity: 1, y: 0 } : { opacity: 0, y: 40 }}
          transition={{ duration: 0.7, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
          className="max-w-3xl mx-auto"
        >
          {appState.isWaitlistMode ? (
            <>
              <h2 className="text-public-footer-cta-heading-sm md:text-public-footer-cta-heading-md font-serif font-medium mb-6 text-brand">
                {isClosed
                  ? 'This round filled up fast.'
                  : isUnavailable
                    ? 'Join the waitlist'
                    : "Don't miss your spot"}
              </h2>
              <p className="text-lg text-copy-muted mb-10 max-w-xl mx-auto">
                {isClosed
                  ? "Leave your email and you'll be first to know when the next spots open."
                  : isUnavailable
                    ? "Leave your email and you'll be first to know when coaching opens."
                    : "Join the waiting list and you'll be first to know when coaching opens — plus reduced pricing on every plan, reserved for early signups."}
              </p>
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={isTextInView ? { opacity: 1, y: 0 } : { opacity: 0, y: 20 }}
                transition={{ duration: 0.5, delay: 0.35, ease: [0.16, 1, 0.3, 1] }}
                data-parity="footer-actions"
                className="space-y-6"
              >
                <WaitlistEmailForm
                  availability={appState.waitlistAvailability}
                  variant="light"
                />
                <WaitlistAvailabilityStatus
                  announcement="none"
                  availability={appState.waitlistAvailability}
                  variant="light"
                />
              </motion.div>
            </>
          ) : (
            <>
              <h2 className="text-public-footer-cta-heading-sm md:text-public-footer-cta-heading-md font-serif font-medium mb-6 text-brand">
                Not ready for 1-on-1 coaching?
              </h2>
              <p className="text-lg text-copy-muted mb-10 max-w-xl mx-auto">
                That's okay. Start with my free guides: workouts, habit tips, and simple nutrition advice, no card needed.
              </p>
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={isTextInView ? { opacity: 1, y: 0 } : { opacity: 0, y: 20 }}
                transition={{ duration: 0.5, delay: 0.35, ease: [0.16, 1, 0.3, 1] }}
                data-parity="footer-actions"
                className="flex flex-col sm:flex-row items-center justify-center gap-4"
              >
                <Link
                  to="/store"
                  className={buttonVariants({ className: 'px-6', elevation: 'raised', press: 'scale', size: 'md-grow', weight: 'regular', width: 'full-below-sm' })}
                >
                  Browse the free resources
                </Link>
                <Link
                  to="/pricing"
                  className={buttonVariants({ className: 'px-6', press: 'scale', size: 'md-grow', variant: 'outline-brand', weight: 'regular', width: 'full-below-sm' })}
                >
                  See coaching plans
                </Link>
              </motion.div>
            </>
          )}
        </motion.div>
        <LegalNav className="mx-auto mt-24 max-w-3xl border-t border-brand-soft pt-8" />
      </motion.div>
    </section>
  );
}
