import { COACH_DISPLAY_NAME } from "~/shared/brand";

import { CHECK_IN_FORM_BELL_KINDS } from "~/bounded-contexts/programs/check-in-forms/public/check-in-form-bell";
import { CLIENT_CHECK_IN_FORM_PATH } from "~/bounded-contexts/programs/check-in-forms/public/paths";

type DescribedCheckInFormNotification = {
  title: string;
  line: string;
  href: string;
};

export function describeCheckInFormNotification(notification: {
  kind: string;
}): DescribedCheckInFormNotification | null {
  switch (notification.kind) {
    case CHECK_IN_FORM_BELL_KINDS.due:
      return {
        title: "Your check-in form is due",
        line: `Tell ${COACH_DISPLAY_NAME} how your training has been going.`,
        href: CLIENT_CHECK_IN_FORM_PATH,
      };
    case CHECK_IN_FORM_BELL_KINDS.reminder:
      return {
        title: "Your check-in form is still due",
        line: `A few minutes to tell ${COACH_DISPLAY_NAME} how it's going.`,
        href: CLIENT_CHECK_IN_FORM_PATH,
      };
    default:
      return null;
  }
}
