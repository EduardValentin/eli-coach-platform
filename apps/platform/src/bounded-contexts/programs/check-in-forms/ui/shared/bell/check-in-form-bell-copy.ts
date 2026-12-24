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
  if (notification.kind !== CHECK_IN_FORM_BELL_KINDS.due) {
    return null;
  }

  return {
    title: "Your check-in form is due",
    line: `Tell ${COACH_DISPLAY_NAME} how your training has been going.`,
    href: CLIENT_CHECK_IN_FORM_PATH,
  };
}
