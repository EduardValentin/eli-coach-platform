import { cn, useCalendarDayTimeZone } from "~/shared/design-system/lib";
import {
  EmptyState,
  PortalBackLink,
  PortalPageHeader,
} from "~/shared/design-system/portal";
import {
  Alert,
  buttonVariants,
  cardVariants,
} from "~/shared/design-system/primitives";
import { ClipboardCheck, ClipboardList, type LucideIcon } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { Link } from "react-router";

import type { CheckInFormProblem } from "~/bounded-contexts/programs/check-in-forms/public/check-in-form-answers";
import {
  checkInFormStandingOf,
  type OwnCheckInFormView,
} from "~/bounded-contexts/programs/check-in-forms/public/own-check-in-form";

import { CHECK_IN_FORM_COPY, nextSendSentence } from "./check-in-form-copy";
import { CheckInFormFields } from "./check-in-form-fields";
import { useLogPages, type LogPages } from "./log-pages/use-log-pages";
import {
  useSendCheckInForm,
  type CheckInFormSendOutcome,
} from "./use-send-check-in-form";

type CheckInFormScreenProps = {
  view: OwnCheckInFormView;
  programHref: string;
  checkInCallsHref: string;
};

type NoticeCardProps = {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: ReactNode;
};

type CheckInFormBodyProps = {
  view: OwnCheckInFormView;
  timeZone: string;
  sending: ReturnType<typeof useSendCheckInForm>;
  logPages: LogPages;
};

const NO_PROBLEMS: readonly CheckInFormProblem[] = [];

function NoticeCard({ action, description, icon, title }: NoticeCardProps) {
  return (
    <div className={cardVariants({ variant: "panel" })}>
      <EmptyState
        action={action}
        description={description}
        icon={icon}
        title={title}
      />
    </div>
  );
}

function sendProblemOf(
  outcome: CheckInFormSendOutcome | null,
  timeZone: string,
): string | null {
  if (outcome?.kind === "failed") return CHECK_IN_FORM_COPY.sendFailed;
  if (outcome?.kind !== "already-sent") return null;

  return `${CHECK_IN_FORM_COPY.alreadySent} ${nextSendSentence(outcome.nextSend, timeZone)}`;
}

function CheckInFormBody({
  view,
  timeZone,
  sending,
  logPages,
}: CheckInFormBodyProps) {
  if (view.state === "no-form") {
    return (
      <NoticeCard
        description={CHECK_IN_FORM_COPY.noForm.description}
        icon={ClipboardList}
        title={CHECK_IN_FORM_COPY.noForm.title}
      />
    );
  }

  const standing = checkInFormStandingOf(view, timeZone);
  if (standing.status === "sent" && !sending.started) {
    return (
      <NoticeCard
        description={nextSendSentence(standing.nextSend, timeZone)}
        icon={ClipboardCheck}
        title={CHECK_IN_FORM_COPY.sentTitle}
      />
    );
  }

  const outcome = sending.outcome;
  const sendProblem = sending.sending ? null : sendProblemOf(outcome, timeZone);

  return (
    <div className="grid gap-6">
      {sendProblem && <Alert>{sendProblem}</Alert>}
      <div
        className={cn(cardVariants({ variant: "panel" }), "p-6 sm:p-8 lg:p-10")}
      >
        <CheckInFormFields
          attachmentsProblem={
            outcome?.kind === "invalid" ? outcome.attachmentsProblem : null
          }
          logPages={logPages}
          onSend={sending.send}
          problems={
            outcome?.kind === "invalid" ? outcome.problems : NO_PROBLEMS
          }
          sending={sending.sending}
        />
      </div>
    </div>
  );
}

export function CheckInFormScreen({
  view,
  programHref,
  checkInCallsHref,
}: CheckInFormScreenProps) {
  const timeZone = useCalendarDayTimeZone();
  const heading = useRef<HTMLHeadingElement>(null);
  const sending = useSendCheckInForm();
  const logPages = useLogPages(sending.sendId);
  const confirmed = sending.outcome?.kind === "sent";

  useEffect(() => {
    if (confirmed) heading.current?.focus();
  }, [confirmed]);

  return (
    <div>
      <PortalBackLink to={programHref}>
        {CHECK_IN_FORM_COPY.back}
      </PortalBackLink>
      <PortalPageHeader
        headingRef={heading}
        subtitle={CHECK_IN_FORM_COPY.subtitle}
        title={CHECK_IN_FORM_COPY.title}
      />
      <div role="status">
        {confirmed && (
          <NoticeCard
            action={
              <Link
                className={buttonVariants({ variant: "primary" })}
                to={checkInCallsHref}
              >
                {CHECK_IN_FORM_COPY.confirmation.link}
              </Link>
            }
            description={CHECK_IN_FORM_COPY.confirmation.description}
            icon={ClipboardCheck}
            title={CHECK_IN_FORM_COPY.confirmation.title}
          />
        )}
      </div>
      {!confirmed && (
        <CheckInFormBody
          logPages={logPages}
          sending={sending}
          timeZone={timeZone}
          view={view}
        />
      )}
    </div>
  );
}
