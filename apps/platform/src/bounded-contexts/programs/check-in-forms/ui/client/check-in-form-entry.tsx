import { useCalendarDayTimeZone } from "~/shared/design-system/lib";
import {
  Badge,
  Button,
  buttonVariants,
  DisabledActionHint,
} from "~/shared/design-system/primitives";
import { Link } from "react-router";

import {
  checkInFormStandingOf,
  isCheckInFormDue,
  type OwnCheckInFormView,
} from "~/bounded-contexts/programs/check-in-forms/public/own-check-in-form";

import { CHECK_IN_FORM_COPY, nextSendSentence } from "./check-in-form-copy";

type CheckInFormEntryProps = {
  view: OwnCheckInFormView;
  href: string;
};

export function CheckInFormEntry({ view, href }: CheckInFormEntryProps) {
  const timeZone = useCalendarDayTimeZone();

  if (view.state === "no-form") return null;

  const standing = checkInFormStandingOf(view, timeZone);

  if (standing.status === "open") {
    return (
      <Link
        className={buttonVariants({ size: "sm", variant: "outline" })}
        to={href}
      >
        {CHECK_IN_FORM_COPY.title}
        {isCheckInFormDue(view, timeZone) && (
          <>
            {" "}
            <Badge tone="pending">{CHECK_IN_FORM_COPY.due.badge}</Badge>
          </>
        )}
      </Link>
    );
  }

  return (
    <DisabledActionHint
      reason={`${CHECK_IN_FORM_COPY.sentReason} ${nextSendSentence(standing.nextSend, timeZone)}`}
    >
      <Button size="sm" variant="outline">
        {CHECK_IN_FORM_COPY.title}
      </Button>
    </DisabledActionHint>
  );
}
