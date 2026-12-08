import { Navbar } from '../components/Navbar';
import { BundleSelector } from '../components/BundleSelector';
import { Link } from 'react-router';
import { ArrowRight } from 'lucide-react';
import {
  PROTOTYPE_REDUCED_PRICING_PLACES_TOTAL,
  useAppState,
} from '../context/AppContext';
import { WaitlistEmailForm } from '../components/waitlist/WaitlistEmailForm';
import { WaitlistAvailabilityStatus } from '../components/waitlist/WaitlistAvailabilityStatus';
import { LegalFooter } from '../components/legal/LegalNav';
import { buttonVariants } from '../components/ui/button';
import { cn } from '../components/ui/utils';
import { cardVariants } from '../components/ui/card';

export function Pricing() {
  const { appState } = useAppState();
  const placesRemaining = appState.waitlistReducedPricingPlacesRemaining;
  const reducedPricingPlaces =
    appState.isWaitlistMode && placesRemaining !== null && placesRemaining > 0
      ? { remaining: placesRemaining, total: PROTOTYPE_REDUCED_PRICING_PLACES_TOTAL }
      : null;
  const showsWaitlistPricing = reducedPricingPlaces !== null;
  const usesNeutralWaitlistCopy =
    appState.waitlistAvailability === 'closed' ||
    appState.waitlistAvailability === null;

  return (
    <>
    <main className="w-full min-h-screen bg-surface-page pb-24">
      <Navbar theme="dark" />

      <section className="max-w-7xl mx-auto px-6 pt-32" data-parity-root="Pricing">
        <header className="text-center max-w-3xl mx-auto mb-16">
          <h1 className="font-serif text-4xl md:text-5xl lg:text-6xl text-foreground mb-6 tracking-tight">
            Coaching Plans
          </h1>
          <p className="text-lg text-copy-muted mb-8">
            {appState.isWaitlistMode
              ? showsWaitlistPricing
                ? 'Join the waitlist and lock in reduced pricing on every coaching plan.'
                : 'Join the waitlist to hear when coaching opens.'
              : 'Choose your plan.'}
          </p>
        </header>

        {reducedPricingPlaces ? (
          <BundleSelector
            mode="public"
            pricing="waitlist"
            reducedPricingPlaces={reducedPricingPlaces}
          />
        ) : (
          <BundleSelector mode="public" pricing="regular" />
        )}

        <p className="max-w-2xl mx-auto text-center text-sm text-copy-muted mb-14">
          On the 3- and 6-month plans, you may cancel within the first 7 days if coaching is not the right fit. After that, the full plan commitment applies.
        </p>

        <section className={cn(cardVariants(), 'max-w-4xl mx-auto text-center p-8 md:p-12')}>
          {appState.isWaitlistMode ? (
            <>
              <h2 className="font-serif text-2xl text-foreground mb-4">
                {usesNeutralWaitlistCopy
                  ? 'Join the coaching waitlist'
                  : 'Interested in the waitlist price?'}
              </h2>
              <p className="text-copy-muted mb-8">
                Leave your email and you'll be the first to know when spots open.
              </p>
              <WaitlistEmailForm
                availability={appState.waitlistAvailability}
                variant="light"
              />
              <div className="mt-6">
                <WaitlistAvailabilityStatus
                  availability={appState.waitlistAvailability}
                  variant="light"
                />
              </div>
            </>
          ) : (
            <>
              <h2 className="font-serif text-2xl text-foreground mb-4">Ready to start?</h2>
              <p className="text-copy-muted mb-8">
                We start with a free 30-minute call. We'll talk about your goals and your routine, and I'll explain how coaching works. Together, we'll see if it feels right. No pressure to decide.
              </p>
              <Link
                to="/book"
                className={buttonVariants({ elevation: 'raised', size: 'lg' })}
              >
                Book a Call <ArrowRight size={18} />
              </Link>
            </>
          )}
        </section>
      </section>
    </main>
    <LegalFooter />
    </>
  );
}
