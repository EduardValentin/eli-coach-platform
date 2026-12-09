import { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Check, CloudOff, Loader2, Mail, MailQuestion } from 'lucide-react';
import { DeadEndLink, ErrorPage } from '../components/ErrorPage';
import { Button } from '../components/ui/button';
import { InlineProblem } from '../components/ui/inline-problem';
import { useAppState } from '../context/AppContext';
import { useFragmentToken } from '../hooks/useFragmentToken';
import {
  confirmWaitlistEmail,
  resolveWaitlistConfirmation,
} from '../services/waitlistService';

const TOKEN_STORAGE_KEY = 'waitlist-confirmation';
const LANDMARK_LABEL = 'Waitlist confirmation';
const EYEBROW = 'Waitlist';
const BACK_TO_HOME = 'Back to home';
const PRESS_FAILURE = 'Something went wrong on our end. Try again in a moment.';

type ConfirmationOutcome = 'reserved' | 'regular' | 'invalid';

type Phase =
  | { kind: 'opening' }
  | { kind: 'opening-failed' }
  | { kind: 'ready'; pressing: boolean; failed: boolean }
  | { kind: 'outcome'; outcome: ConfirmationOutcome };

const OUTCOMES = {
  reserved: {
    icon: Check,
    iconTone: 'secondary',
    title: "You're in.",
    description:
      "Your email is confirmed and a reduced-price spot is yours. I'll email you when coaching opens.",
  },
  regular: {
    icon: Check,
    iconTone: 'neutral',
    title: "You're on the list.",
    description:
      "Your email is confirmed. The reduced-price spots were taken before you confirmed, so this signup is at regular pricing. I'll email you when coaching opens.",
  },
  invalid: {
    icon: MailQuestion,
    iconTone: 'neutral',
    title: "This link isn't valid anymore.",
    description:
      "It may have expired or been replaced by a newer one. Enter your email again and I'll send you a fresh link.",
  },
} as const;

export function WaitlistConfirm() {
  const token = useFragmentToken(TOKEN_STORAGE_KEY);
  const { appState, setAppState } = useAppState();
  const shouldReduceMotion = useReducedMotion() === true;
  const [phase, setPhase] = useState<Phase>({ kind: 'opening' });
  const [openingAttempt, setOpeningAttempt] = useState(0);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const confirmButtonRef = useRef<HTMLButtonElement>(null);
  const focusHeadingOnNextPhase = useRef(false);
  const focusConfirmOnNextPhase = useRef(false);

  const { waitlistConfirmationLink, waitlistConfirmationPress } = appState;
  const placesRemaining = appState.waitlistReducedPricingPlacesRemaining;

  useEffect(() => {
    if (token === null) return;

    let current = true;
    setPhase({ kind: 'opening' });

    resolveWaitlistConfirmation(token, waitlistConfirmationLink).then(
      (resolved) => {
        if (!current) return;

        setPhase(
          resolved === 'ready'
            ? { kind: 'ready', pressing: false, failed: false }
            : { kind: 'outcome', outcome: resolved },
        );
      },
      () => {
        if (current) setPhase({ kind: 'opening-failed' });
      },
    );

    return () => {
      current = false;
    };
  }, [token, waitlistConfirmationLink, openingAttempt]);

  useEffect(() => {
    if (!focusHeadingOnNextPhase.current) return;

    focusHeadingOnNextPhase.current = false;
    headingRef.current?.focus();
  }, [phase]);

  useEffect(() => {
    if (!focusConfirmOnNextPhase.current) return;

    focusConfirmOnNextPhase.current = false;
    confirmButtonRef.current?.focus();
  }, [phase]);

  const press = async () => {
    setPhase({ kind: 'ready', pressing: true, failed: false });

    try {
      const result = await confirmWaitlistEmail(token ?? '', {
        pressOutcome: waitlistConfirmationPress,
        placesRemaining,
      });

      if (result.tookSpot && placesRemaining !== null) {
        setAppState({ waitlistReducedPricingPlacesRemaining: placesRemaining - 1 });
      }
      focusHeadingOnNextPhase.current = true;
      setPhase({ kind: 'outcome', outcome: result.outcome });
    } catch {
      focusConfirmOnNextPhase.current = true;
      setPhase({ kind: 'ready', pressing: false, failed: true });
    }
  };

  if (phase.kind === 'opening') {
    return (
      <main
        aria-label={LANDMARK_LABEL}
        className="flex min-h-screen items-center justify-center bg-surface-page px-6"
        data-parity-root="WaitlistConfirm"
      >
        <p aria-busy="true" className="text-base text-text-secondary" role="status">
          Checking your link…
        </p>
      </main>
    );
  }

  return (
    <motion.div
      key={phase.kind === 'outcome' ? phase.outcome : phase.kind}
      initial={shouldReduceMotion ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: shouldReduceMotion ? 0 : 0.2 }}
    >
      {phase.kind === 'ready' ? (
        <ErrorPage
          icon={Mail}
          iconParity="confirm-icon"
          eyebrow={EYEBROW}
          title="Confirm your email"
          headingRef={headingRef}
          description="Press the button to confirm your email and finish joining the waitlist."
          landmarkLabel={LANDMARK_LABEL}
          parityRoot="WaitlistConfirm"
        >
          <div className="flex flex-col items-center gap-4">
            {phase.failed ? (
              <InlineProblem role="alert" data-parity="confirm-problem">
                {PRESS_FAILURE}
              </InlineProblem>
            ) : null}
            <Button
              ref={confirmButtonRef}
              aria-busy={phase.pressing}
              aria-label={phase.pressing ? 'Confirming your email' : undefined}
              disabled={phase.pressing}
              onClick={press}
              size="lg"
              type="button"
            >
              <span className={phase.pressing ? 'invisible' : undefined}>Confirm my email</span>
              {phase.pressing ? (
                <Loader2
                  aria-hidden="true"
                  className="absolute animate-spin motion-reduce:hidden"
                  size={20}
                />
              ) : null}
            </Button>
          </div>
        </ErrorPage>
      ) : null}
      {phase.kind === 'opening-failed' ? (
        <ErrorPage
          icon={CloudOff}
          iconParity="confirm-icon"
          eyebrow={EYEBROW}
          title="Something went wrong on our end."
          headingRef={headingRef}
          description="Try again in a moment."
          landmarkLabel={LANDMARK_LABEL}
          parityRoot="WaitlistConfirm"
        >
          <Button
            onClick={() => setOpeningAttempt((attempt) => attempt + 1)}
            size="lg"
            type="button"
            variant="inverted"
          >
            Try again
          </Button>
        </ErrorPage>
      ) : null}
      {phase.kind === 'outcome' ? (
        <ErrorPage
          icon={OUTCOMES[phase.outcome].icon}
          iconParity="confirm-icon"
          iconTone={OUTCOMES[phase.outcome].iconTone}
          eyebrow={EYEBROW}
          title={OUTCOMES[phase.outcome].title}
          headingRef={headingRef}
          description={OUTCOMES[phase.outcome].description}
          landmarkLabel={LANDMARK_LABEL}
          parityRoot="WaitlistConfirm"
        >
          <DeadEndLink direction="back" to="/">
            {BACK_TO_HOME}
          </DeadEndLink>
        </ErrorPage>
      ) : null}
    </motion.div>
  );
}
