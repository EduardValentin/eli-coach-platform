import { ELI_COACH_CONTACT_EMAIL } from "~/shared/brand";
import { WAITLIST_MARKETING_CONSENT } from "~/bounded-contexts/legal/public";
import type { WaitlistPresentation } from "~/bounded-contexts/sales/waitlist/ui/shared/waitlist-presentation";
import { cn } from "~/shared/design-system/lib";
import {
  publicEaseOut,
  useClientReducedMotionPreference,
} from "~/shared/design-system/motion";
import { Button } from "~/shared/design-system/primitives";
import { RECORDING_BLOCK } from "~/shared/visitor-analytics/recording-marks";
import { sendVisitorEvent } from "~/shared/visitor-analytics/visitor-events";
import { AlertCircle, Loader2, Mail } from "lucide-react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import type { ChangeEvent, FormEvent } from "react";
import { useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router";

import {
  BotDetectionWidget,
  TURNSTILE_RESPONSE_FIELD,
  type BotDetectionConfig,
} from "~/shared/submission-checks/bot-detection";

import {
  resolveWaitlistErrorMessage,
  type WaitlistClientError,
} from "./errors";
import { waitlistApiUrl } from "./api-client";
import { useWaitlistSubmission } from "./submission";

type WaitlistEmailFormProps = {
  botDetection: BotDetectionConfig;
  mode: WaitlistPresentation["mode"];
  placement: WaitlistFormPlacement;
  variant: WaitlistFormVariant;
};

type WaitlistFormPlacement = "Hero" | "Footer" | "Pricing";

type WaitlistFormVariant = "dark" | "light";

const emailFieldClassName =
  "h-14 w-full rounded-full border px-[min(1.5rem,24px)] text-base outline-none transition-all placeholder:text-[length:min(1rem,8.5vw)]";
const consentLinkClassName =
  "py-1 font-medium underline underline-offset-2 hover:no-underline";

export function WaitlistEmailForm(props: WaitlistEmailFormProps) {
  const { botDetection, mode, placement, variant } = props;
  const [email, setEmail] = useState("");
  const errorId = useId();
  const submission = useWaitlistSubmission(botDetection);
  const isDark = variant === "dark";
  const hasReportedStart = useRef(false);
  const hasReportedSubmission = useRef(false);

  useEffect(() => {
    if (submission.isSubmitted && !hasReportedSubmission.current) {
      hasReportedSubmission.current = true;
      sendVisitorEvent({
        name: "Waitlist form submitted",
        data: { placement },
      });
    }
  }, [placement, submission.isSubmitted]);

  function handleEmailChange(event: ChangeEvent<HTMLInputElement>) {
    const nextEmail = event.target.value;
    setEmail(nextEmail);

    if (nextEmail !== "" && !hasReportedStart.current) {
      hasReportedStart.current = true;
      sendVisitorEvent({ name: "Waitlist form started", data: { placement } });
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    submission.submitForm(event.currentTarget);
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="mx-auto w-full max-w-lg">
        <AnimatePresence mode="wait">
          {submission.isSubmitted ? (
            <WaitlistJoinedMessage key="success" variant={variant} />
          ) : (
            <motion.form
              action={waitlistApiUrl()}
              className="flex flex-col gap-3"
              exit={{ opacity: 0, scale: 0.95 }}
              key="form"
              method="post"
              noValidate
              onSubmit={handleSubmit}
              transition={{ duration: 0.2 }}
            >
              <WaitlistConsentNotice variant={variant} />
              <div className="flex flex-col gap-3 md:flex-row">
                <label className="block min-w-0 flex-1">
                  <span className="sr-only">Email address</span>
                  <input
                    aria-describedby={submission.error ? errorId : undefined}
                    aria-invalid={submission.error ? true : undefined}
                    autoComplete="email"
                    className={cn(emailFieldClassName, {
                      "border-control-border-soft bg-surface-base text-text-primary placeholder:text-placeholder-soft":
                        !isDark,
                      "border-surface-base/50 bg-surface-base/10 text-text-inverted placeholder:text-text-inverted/70 backdrop-blur-md":
                        isDark,
                    })}
                    disabled={submission.isSubmitting}
                    inputMode="email"
                    name="email"
                    onChange={handleEmailChange}
                    placeholder="Enter your email"
                    required
                    type="text"
                    value={email}
                  />
                </label>
                <input
                  className={RECORDING_BLOCK}
                  data-testid="bot-detection-response"
                  name={TURNSTILE_RESPONSE_FIELD}
                  readOnly
                  type="hidden"
                  value={submission.botDetectionToken}
                />
                <Button
                  aria-label={
                    submission.isSubmitting
                      ? waitlistLoadingLabel(mode)
                      : undefined
                  }
                  className="h-auto min-h-(--size-control-lg) py-2 whitespace-normal"
                  disabled={submission.isSubmitting || !email.trim()}
                  press="scale"
                  size="lg"
                  type="submit"
                  weight="semibold"
                >
                  {submission.isSubmitting ? (
                    <WaitlistSubmittingLabel mode={mode} />
                  ) : (
                    waitlistSubmitLabel(mode)
                  )}
                </Button>
              </div>
              <div className="absolute size-0 overflow-hidden">
                <BotDetectionWidget {...submission.botDetectionWidgetProps} />
              </div>
            </motion.form>
          )}
        </AnimatePresence>
        <WaitlistErrorAlert
          botDetectionError={submission.botDetectionError}
          error={submission.error}
          errorId={errorId}
          variant={variant}
        />
      </div>
    </MotionConfig>
  );
}

function waitlistLoadingLabel(mode: WaitlistPresentation["mode"]): string {
  return mode === "closed" ? "Joining the notify list" : "Joining the list";
}

function WaitlistJoinedMessage(props: { variant: WaitlistFormVariant }) {
  const messageRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messageRef.current?.focus();
  }, []);

  return (
    <motion.div
      animate={{ opacity: 1, scale: 1 }}
      className="flex flex-col items-center py-2 outline-none"
      initial={{ opacity: 0, scale: 0.95 }}
      ref={messageRef}
      tabIndex={-1}
      transition={{ duration: 0.4, ease: publicEaseOut }}
    >
      <p
        className={cn(
          "flex items-center gap-2 font-heading text-xl font-medium",
          {
            "text-text-inverted": props.variant === "dark",
            "text-text-primary": props.variant === "light",
          },
        )}
      >
        <Mail
          aria-hidden="true"
          className={cn({
            "text-text-inverted": props.variant === "dark",
            "text-brand-secondary": props.variant === "light",
          })}
          size={24}
          strokeWidth={1.5}
        />
        One more step.
      </p>
      <p
        className={cn("mt-2 max-w-md text-balance text-center text-base", {
          "text-text-inverted/80": props.variant === "dark",
          "text-copy-muted": props.variant === "light",
        })}
      >
        Check your inbox and click the link in the email to confirm your spot.
      </p>
    </motion.div>
  );
}

function WaitlistConsentNotice(props: { variant: WaitlistFormVariant }) {
  return (
    <p
      className={cn("text-balance text-sm leading-snug", {
        "text-text-inverted/70": props.variant === "dark",
        "text-text-secondary": props.variant === "light",
      })}
    >
      {WAITLIST_MARKETING_CONSENT.beforePrivacyPolicyLink}
      <Link className={consentLinkClassName} reloadDocument to="/privacy">
        {WAITLIST_MARKETING_CONSENT.privacyPolicyLinkLabel}
      </Link>
      {WAITLIST_MARKETING_CONSENT.afterPrivacyPolicyLink}
    </p>
  );
}

function waitlistSubmitLabel(mode: WaitlistPresentation["mode"]): string {
  return mode === "closed" ? "Notify me" : "Join the list";
}

function WaitlistSubmittingLabel(props: {
  mode: WaitlistPresentation["mode"];
}) {
  const shouldReduceMotion = useClientReducedMotionPreference();

  if (shouldReduceMotion) {
    return <span>{waitlistLoadingLabel(props.mode)}…</span>;
  }

  return (
    <Loader2 aria-hidden="true" className="mx-auto animate-spin" size={20} />
  );
}

function WaitlistErrorAlert(props: {
  botDetectionError: string | null;
  error: WaitlistClientError | null;
  errorId: string;
  variant: WaitlistFormVariant;
}) {
  const { botDetectionError, error, errorId, variant } = props;
  const hasError = botDetectionError !== null || error !== null;

  return (
    <AnimatePresence>
      {hasError ? (
        <motion.div
          animate={{ opacity: 1, y: 0 }}
          className={cn(
            "mt-3 flex items-start justify-center gap-2 text-sm leading-snug",
            {
              "text-feedback-danger": variant === "light",
              "text-feedback-danger-on-inverted": variant === "dark",
            },
          )}
          exit={{ opacity: 0, y: -4 }}
          id={errorId}
          initial={{ opacity: 0, y: -4 }}
          role="alert"
        >
          <AlertCircle
            aria-hidden="true"
            className="mt-0.5 shrink-0"
            size={16}
          />
          <p className="text-left">
            {botDetectionError ??
              (error ? <WaitlistErrorContent error={error} /> : null)}
          </p>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

function WaitlistErrorContent(props: { error: WaitlistClientError }) {
  const { error } = props;

  if (error.code !== "server_error") {
    return <span>{resolveWaitlistErrorMessage(error)}</span>;
  }

  return (
    <span>
      {resolveWaitlistErrorMessage(error)} — or email{" "}
      <a
        className="underline underline-offset-2 hover:no-underline"
        href={`mailto:${ELI_COACH_CONTACT_EMAIL}`}
      >
        {ELI_COACH_CONTACT_EMAIL}
      </a>{" "}
      if it keeps happening.
    </span>
  );
}
