import { useCalendarDayTimeZone } from "~/shared/design-system/lib";
import { WidgetLink } from "~/shared/design-system/portal";

import {
  isCheckInFormDue,
  type OwnCheckInFormView,
} from "~/bounded-contexts/programs/check-in-forms/public/own-check-in-form";

import { CHECK_IN_FORM_COPY } from "./check-in-form-copy";

type CheckInFormDueLineProps = {
  view: OwnCheckInFormView;
  href: string;
};

export function CheckInFormDueLine({ view, href }: CheckInFormDueLineProps) {
  const timeZone = useCalendarDayTimeZone();

  if (view.state === "no-form" || !isCheckInFormDue(view, timeZone)) {
    return null;
  }

  return (
    <p className="mb-8">
      <WidgetLink className="relative hit-area" to={href} trailing="arrow">
        {CHECK_IN_FORM_COPY.due.line}
      </WidgetLink>
    </p>
  );
}
