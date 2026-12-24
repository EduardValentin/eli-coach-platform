import { COACH_DISPLAY_NAME } from "~/shared/brand";

import type {
  DescribedNotification,
  NotificationDescriber,
  NotificationReply,
} from "~/bounded-contexts/clients/notifications/public/notifications";
import {
  CHECK_IN_FORM_BELL_KINDS,
  checkInFormSentFactsSchema,
} from "~/bounded-contexts/programs/check-in-forms/public/check-in-form-bell";
import {
  CLIENT_CHECK_IN_FORM_PATH,
  coachCheckInFormPath,
} from "~/bounded-contexts/programs/check-in-forms/public/paths";

const UNNAMED_CLIENT = "Your client";

export const describeCheckInFormNotification: NotificationDescriber = (
  notification,
  reading,
) => {
  switch (notification.kind) {
    case CHECK_IN_FORM_BELL_KINDS.due:
      return {
        title: "Your check-in form is due",
        line: `Tell ${COACH_DISPLAY_NAME} how your training has been going.`,
        href: CLIENT_CHECK_IN_FORM_PATH,
      };
    case CHECK_IN_FORM_BELL_KINDS.sent:
      return reading.party === "coach"
        ? describeSentForm(notification.facts)
        : null;
    default:
      return null;
  }
};

function describeSentForm(
  facts: NotificationReply["facts"],
): DescribedNotification | null {
  const parsed = checkInFormSentFactsSchema.safeParse(facts);

  if (!parsed.success) {
    return null;
  }

  const { clientId, clientName, formId, pain } = parsed.data;

  return {
    title:
      pain === "reported"
        ? "Check-in form sent, pain reported"
        : "Check-in form sent",
    line: `${clientName || UNNAMED_CLIENT} sent her check-in form.`,
    href: coachCheckInFormPath({ clientId, formId }),
  };
}
