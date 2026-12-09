import { Check, CloudOff, Loader2, Mail, MailQuestion } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, type ComponentProps, type ReactNode } from "react";

import { DeadEndLink, DeadEndPage } from "~/shared/design-system/layout";
import { Button, InlineProblem } from "~/shared/design-system/primitives";

import {
  useWaitlistConfirmation,
  type ConfirmationOutcome,
  type ConfirmationPhase,
} from "./confirmation-resolution";

const PARITY_ROOT = "WaitlistConfirm";
const LANDMARK_LABEL = "Waitlist confirmation";
const EYEBROW = "Waitlist";
const FADE_SECONDS = 0.2;
const ICON_SIZE = 36;
const PRESS_FAILURE = "Something went wrong on our end. Try again in a moment.";

type OutcomeContent = {
  description: string;
  icon: ReactNode;
  iconTone: ComponentProps<typeof DeadEndPage>["iconTone"];
  title: string;
};

const OUTCOMES = {
  reserved: {
    description:
      "Your email is confirmed and a reduced-price spot is yours. I'll email you when coaching opens.",
    icon: <Check aria-hidden="true" size={ICON_SIZE} />,
    iconTone: "secondary",
    title: "You're in.",
  },
  regular: {
    description:
      "Your email is confirmed. The reduced-price spots were taken before you confirmed, so this signup is at regular pricing. I'll email you when coaching opens.",
    icon: <Check aria-hidden="true" size={ICON_SIZE} />,
    iconTone: "neutral",
    title: "You're on the list.",
  },
  invalid: {
    description:
      "It may have expired or been replaced by a newer one. Enter your email again and I'll send you a fresh link.",
    icon: <MailQuestion aria-hidden="true" size={ICON_SIZE} />,
    iconTone: "neutral",
    title: "This link isn't valid anymore.",
  },
} as const satisfies Record<ConfirmationOutcome, OutcomeContent>;

export function WaitlistConfirmation() {
  const { confirm, phase, reopen } = useWaitlistConfirmation();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const confirmButtonRef = useRef<HTMLButtonElement>(null);
  const restoreFocusAfterPress = useRef(false);
  const shouldReduceMotion = useReducedMotion() === true;

  useEffect(() => {
    if (!restoreFocusAfterPress.current) {
      return;
    }

    if (phase.kind === "outcome") {
      headingRef.current?.focus();
    }

    if (phase.kind === "ready" && phase.press === "failed") {
      confirmButtonRef.current?.focus();
    }

    if (phase.kind !== "ready" || phase.press !== "pressing") {
      restoreFocusAfterPress.current = false;
    }
  }, [phase]);

  if (phase.kind === "opening") {
    return <CheckingLink />;
  }

  return (
    <motion.div
      animate={{ opacity: 1 }}
      initial={shouldReduceMotion ? false : { opacity: 0 }}
      key={phaseKey(phase)}
      transition={{ duration: shouldReduceMotion ? 0 : FADE_SECONDS }}
    >
      <ConfirmationBody
        confirmButtonRef={confirmButtonRef}
        headingRef={headingRef}
        onPress={() => {
          restoreFocusAfterPress.current = true;
          void confirm();
        }}
        onTryAgain={reopen}
        phase={phase}
      />
    </motion.div>
  );
}

function phaseKey(phase: ConfirmationPhase): string {
  return phase.kind === "outcome" ? phase.outcome : phase.kind;
}

function CheckingLink() {
  return (
    <main
      aria-label={LANDMARK_LABEL}
      className="flex min-h-screen items-center justify-center bg-surface-page px-6"
      data-parity-root={PARITY_ROOT}
    >
      <p
        aria-busy="true"
        className="text-base text-text-secondary"
        role="status"
      >
        Checking your link…
      </p>
    </main>
  );
}

function ConfirmationBody(props: {
  confirmButtonRef: React.RefObject<HTMLButtonElement | null>;
  headingRef: React.RefObject<HTMLHeadingElement | null>;
  onPress: () => void;
  onTryAgain: () => void;
  phase: Exclude<ConfirmationPhase, { kind: "opening" }>;
}) {
  const { confirmButtonRef, headingRef, onPress, onTryAgain, phase } = props;

  if (phase.kind === "ready") {
    return (
      <DeadEndPage
        data-parity-root={PARITY_ROOT}
        description="Press the button to confirm your email and finish joining the waitlist."
        eyebrow={EYEBROW}
        headingRef={headingRef}
        icon={<Mail aria-hidden="true" size={ICON_SIZE} />}
        iconParity="confirm-icon"
        landmarkLabel={LANDMARK_LABEL}
        title="Confirm your email"
      >
        <div className="flex flex-col items-center gap-4">
          {phase.press === "failed" ? (
            <InlineProblem data-parity="confirm-problem" role="alert">
              {PRESS_FAILURE}
            </InlineProblem>
          ) : null}
          <ConfirmButton
            buttonRef={confirmButtonRef}
            onPress={onPress}
            pressing={phase.press === "pressing"}
          />
        </div>
      </DeadEndPage>
    );
  }

  if (phase.kind === "opening-failed") {
    return (
      <DeadEndPage
        data-parity-root={PARITY_ROOT}
        description="Try again in a moment."
        eyebrow={EYEBROW}
        headingRef={headingRef}
        icon={<CloudOff aria-hidden="true" size={ICON_SIZE} />}
        iconParity="confirm-icon"
        landmarkLabel={LANDMARK_LABEL}
        title="Something went wrong on our end."
      >
        <Button onClick={onTryAgain} size="lg" type="button" variant="inverted">
          Try again
        </Button>
      </DeadEndPage>
    );
  }

  const outcome = OUTCOMES[phase.outcome];

  return (
    <DeadEndPage
      data-parity-root={PARITY_ROOT}
      description={outcome.description}
      eyebrow={EYEBROW}
      headingRef={headingRef}
      icon={outcome.icon}
      iconParity="confirm-icon"
      iconTone={outcome.iconTone}
      landmarkLabel={LANDMARK_LABEL}
      title={outcome.title}
    >
      <DeadEndLink direction="back" to="/">
        Back to home
      </DeadEndLink>
    </DeadEndPage>
  );
}

function ConfirmButton(props: {
  buttonRef: React.RefObject<HTMLButtonElement | null>;
  onPress: () => void;
  pressing: boolean;
}) {
  return (
    <Button
      aria-busy={props.pressing}
      aria-label={props.pressing ? "Confirming your email" : undefined}
      disabled={props.pressing}
      onClick={props.onPress}
      ref={props.buttonRef}
      size="lg"
      type="button"
    >
      <span className={props.pressing ? "invisible" : undefined}>
        Confirm my email
      </span>
      {props.pressing ? (
        <Loader2
          aria-hidden="true"
          className="absolute animate-spin motion-reduce:hidden"
          size={20}
        />
      ) : null}
    </Button>
  );
}
