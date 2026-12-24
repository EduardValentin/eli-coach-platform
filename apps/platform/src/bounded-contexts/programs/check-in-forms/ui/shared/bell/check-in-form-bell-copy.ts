import { COACH_DISPLAY_NAME } from "~/shared/brand";

import {
  CHECK_IN_FORM_BELL_KINDS,
  checkInFormSentFactsSchema,
} from "~/bounded-contexts/programs/check-in-forms/public/check-in-form-bell";
import {
  CLIENT_CHECK_IN_FORM_PATH,
  coachCheckInFormPath,
} from "~/bounded-contexts/programs/check-in-forms/public/paths";

type BellItem = {
  kind: string;
  facts: Readonly<Record<string, string | number>>;
};

type BellReading = {
  party: "client" | "coach";
};

type DescribedCheckInFormNotification = {
  title: string;
  line: string;
  href: string;
};

const UNNAMED_CLIENT = "Your client";

export function describeCheckInFormNotification(
  notification: BellItem,
  reading: BellReading,
): DescribedCheckInFormNotification | null {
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
    case CHECK_IN_FORM_BELL_KINDS.sent:
      return reading.party === "coach"
        ? describeSentForm(notification.facts)
        : null;
    default:
      return null;
  }
}

function describeSentForm(
  facts: BellItem["facts"],
): DescribedCheckInFormNotification | null {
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
