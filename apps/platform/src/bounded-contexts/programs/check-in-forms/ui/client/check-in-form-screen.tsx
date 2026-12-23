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
  Link as TextLink,
} from "~/shared/design-system/primitives";
import { ClipboardCheck, ClipboardList, type LucideIcon } from "lucide-react";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { Link, useRevalidator } from "react-router";

import type {
  CheckInFormDraft,
  CheckInFormProblem,
} from "~/bounded-contexts/programs/check-in-forms/public/check-in-form-answers";
import {
  checkInFormStandingOf,
  type CheckInFormStandingView,
  type OwnCheckInFormView,
} from "~/bounded-contexts/programs/check-in-forms/public/own-check-in-form";
import type { OwnCheckInFormPageView } from "~/bounded-contexts/programs/check-in-forms/public/unfinished-check-in-form";

import { CHECK_IN_FORM_COPY, nextSendSentence } from "./check-in-form-copy";
import { CheckInFormFields } from "./check-in-form-fields";
import { useLogPages, type LogPages } from "./log-pages/use-log-pages";
import { SaveAnnouncement, SaveSlot, saveSlotIsFilled } from "./save-line";
import {
  useKeepUnfinishedForm,
  type KeepingUnfinishedForm,
} from "./use-keep-unfinished-form";
import {
  useSendCheckInForm,
  type CheckInFormSendOutcome,
} from "./use-send-check-in-form";

type CheckInFormScreenProps = {
  view: OwnCheckInFormPageView;
  programHref: string;
  checkInCallsHref: string;
  sentFormsHref: string;
};

type NoticeCardProps = {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: ReactNode;
};

type CheckInFormBodyProps = {
  sentFormsHref: string;
  form: OwnCheckInFormView;
  keptAnswers: CheckInFormDraft | null;
  timeZone: string;
  sending: ReturnType<typeof useSendCheckInForm>;
  keeping: KeepingUnfinishedForm;
  logPages: LogPages;
};

type OpenFormProps = Omit<
  CheckInFormBodyProps,
  "form" | "sentFormsHref" | "timeZone"
> & {
  standing: CheckInFormStandingView;
  timeZone: string;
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

function closedFormProblemOf(part: {
  outcome: CheckInFormSendOutcome | null;
  refusal: KeepingUnfinishedForm["refusal"];
  standing: CheckInFormStandingView;
  timeZone: string;
}): string | null {
  const { outcome, refusal, standing, timeZone } = part;

  if (outcome?.kind === "already-sent") {
    return outcome.nextSend === null
      ? CHECK_IN_FORM_COPY.alreadySent
      : `${CHECK_IN_FORM_COPY.alreadySent} ${nextSendSentence(outcome.nextSend, timeZone)}`;
  }
  if (refusal === "unavailable") return CHECK_IN_FORM_COPY.notAvailable;
  if (refusal !== "already-sent") return null;

  return standing.status === "sent"
    ? `${CHECK_IN_FORM_COPY.changesNotSaved} ${nextSendSentence(standing.nextSend, timeZone)}`
    : CHECK_IN_FORM_COPY.changesNotSaved;
}

function OpenForm({
  keeping,
  keptAnswers,
  logPages,
  sending,
  standing,
  timeZone,
}: OpenFormProps) {
  const [slotHeight, setSlotHeight] = useState(0);
  const measureSlot = useCallback((slot: HTMLDivElement | null) => {
    if (!slot || typeof ResizeObserver === "undefined") return;

    const observer = new ResizeObserver(() =>
      setSlotHeight(slot.getBoundingClientRect().height),
    );
    observer.observe(slot);

    return () => observer.disconnect();
  }, []);
  const outcome = sending.outcome;
  const sendFailed = !sending.sending && outcome?.kind === "failed";
  const closedFormProblem = closedFormProblemOf({
    outcome,
    refusal: keeping.refusal,
    standing,
    timeZone,
  });
  const slotFilled = saveSlotIsFilled({
    problem: closedFormProblem,
    state: keeping.state,
  });

  return (
    <div className="grid gap-6">
      {sendFailed && <Alert>{CHECK_IN_FORM_COPY.sendFailed}</Alert>}
      <SaveAnnouncement
        silent={closedFormProblem !== null}
        state={keeping.state}
      />
      <div
        className="-mt-4 grid gap-2"
        style={
          {
            "--save-slot-height": `${slotFilled ? slotHeight : 0}px`,
          } as CSSProperties
        }
      >
        <SaveSlot
          problem={closedFormProblem}
          ref={measureSlot}
          state={keeping.state}
        />
        <div
          className={cn(
            cardVariants({ variant: "panel" }),
            "p-6 sm:p-8 lg:p-10",
            "**:scroll-mt-[calc(var(--save-slot-height)+var(--portal-top-bar-clearance))] lg:**:scroll-mt-[calc(var(--save-slot-height)+0.5rem)]",
          )}
        >
          <CheckInFormFields
            attachmentsProblem={
              outcome?.kind === "invalid" ? outcome.attachmentsProblem : null
            }
            formClosed={keeping.refusal !== null}
            keptAnswers={keptAnswers}
            logPages={logPages}
            onChange={keeping.changed}
            onSend={sending.send}
            problems={
              outcome?.kind === "invalid" ? outcome.problems : NO_PROBLEMS
            }
            sending={sending.sending}
          />
        </div>
      </div>
    </div>
  );
}

function SeeSentFormsLink({ href }: { href: string }) {
  return (
    <TextLink reach="touch" to={href} variant="underlined">
      {CHECK_IN_FORM_COPY.sentForms.seeLink}
    </TextLink>
  );
}

function CheckInFormBody({
  sentFormsHref,
  form,
  timeZone,
  sending,
  keeping,
  keptAnswers,
  logPages,
}: CheckInFormBodyProps) {
  if (form.state === "no-form") {
    return (
      <NoticeCard
        description={CHECK_IN_FORM_COPY.noForm.description}
        icon={ClipboardList}
        title={CHECK_IN_FORM_COPY.noForm.title}
      />
    );
  }

  const standing = checkInFormStandingOf(form, timeZone);
  if (
    standing.status === "sent" &&
    !sending.started &&
    keeping.refusal === null
  ) {
    return (
      <NoticeCard
        action={<SeeSentFormsLink href={sentFormsHref} />}
        description={nextSendSentence(standing.nextSend, timeZone)}
        icon={ClipboardCheck}
        title={CHECK_IN_FORM_COPY.sentTitle}
      />
    );
  }

  return (
    <OpenForm
      keeping={keeping}
      keptAnswers={keptAnswers}
      logPages={logPages}
      sending={sending}
      standing={standing}
      timeZone={timeZone}
    />
  );
}

export function CheckInFormScreen({
  view,
  programHref,
  checkInCallsHref,
  sentFormsHref,
}: CheckInFormScreenProps) {
  const timeZone = useCalendarDayTimeZone();
  const heading = useRef<HTMLHeadingElement>(null);
  const [sendId] = useState(view.sendId ?? "");
  const [keptAnswers] = useState(view.unfinished?.answers ?? null);
  const [keptFiles] = useState(view.unfinished?.files ?? []);
  const keeping = useKeepUnfinishedForm({
    sendId,
    startsSaved: view.unfinished !== null,
  });
  const sending = useSendCheckInForm(sendId, keeping);
  const logPages = useLogPages({
    sendId: sending.sendId,
    kept: keptFiles,
    onRefused: keeping.refuse,
  });
  const { revalidate } = useRevalidator();
  const confirmed = sending.outcome?.kind === "sent";

  useEffect(() => {
    if (confirmed) heading.current?.focus();
  }, [confirmed]);

  useEffect(() => {
    if (keeping.refusal === "already-sent") void revalidate();
  }, [keeping.refusal, revalidate]);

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
              <div className="flex flex-col items-center gap-4">
                <Link
                  className={buttonVariants({ variant: "primary" })}
                  to={checkInCallsHref}
                >
                  {CHECK_IN_FORM_COPY.confirmation.link}
                </Link>
                <SeeSentFormsLink href={sentFormsHref} />
              </div>
            }
            description={CHECK_IN_FORM_COPY.confirmation.description}
            icon={ClipboardCheck}
            title={CHECK_IN_FORM_COPY.confirmation.title}
          />
        )}
      </div>
      {!confirmed && (
        <CheckInFormBody
          form={view.form}
          keeping={keeping}
          keptAnswers={keptAnswers}
          logPages={logPages}
          sending={sending}
          sentFormsHref={sentFormsHref}
          timeZone={timeZone}
        />
      )}
    </div>
  );
}
