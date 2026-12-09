import { Navbar } from '../components/Navbar';
import { BundleSelector } from '../components/BundleSelector';
import { Link } from 'react-router';
import { ArrowRight } from 'lucide-react';
import { useAppState } from '../context/AppContext';
import { WaitlistEmailForm } from '../components/waitlist/WaitlistEmailForm';
import { LegalFooter } from '../components/legal/LegalNav';
import { buttonVariants } from '../components/ui/button';
import { cn } from '../components/ui/utils';
import { cardVariants } from '../components/ui/card';

export function Pricing() {
  const { appState } = useAppState();
  const placesRemaining = appState.waitlistReducedPricingPlacesRemaining;
  const showsWaitlistPricing =
    appState.isWaitlistMode && placesRemaining !== null && placesRemaining > 0;
  const usesNeutralWaitlistCopy =
    appState.waitlistAvailability === 'closed' ||
    appState.waitlistAvailability === null;

  return (
    <>
    <main className="w-full min-h-screen bg-surface-page">
      <Navbar theme="dark" />

      <section className="max-w-7xl mx-auto px-6 pt-32 pb-24" data-parity-root="Pricing">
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

        <BundleSelector
          mode="public"
          pricing={showsWaitlistPricing ? 'waitlist' : 'regular'}
        />

        <section className={cn(cardVariants(), 'max-w-4xl mx-auto text-center p-8 md:p-12')}>
          {appState.isWaitlistMode ? (
            <>
              <h2 className="font-serif text-2xl text-foreground mb-4">
                {usesNeutralWaitlistCopy
                  ? 'Join the coaching waitlist'
                  : 'Interested in the waitlist price?'}
              </h2>
              <p className="text-copy-muted mb-8">
                {showsWaitlistPricing
                  ? 'Join the waitlist and confirm your email to hold a reduced-price spot.'
                  : "Leave your email and you'll be the first to know when spots open."}
              </p>
              <WaitlistEmailForm
                availability={appState.waitlistAvailability}
                variant="light"
              />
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
