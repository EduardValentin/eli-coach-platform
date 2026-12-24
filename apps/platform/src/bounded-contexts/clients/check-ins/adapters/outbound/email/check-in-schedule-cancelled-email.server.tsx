import { COACH_DISPLAY_NAME } from "~/shared/brand";
import {
  HeroCardEmail,
  HeroCardEmailClosingLine,
  heroCardEmailText,
  type HeroCardEmailContent,
} from "~/shared/email/index.server";

export type CheckInScheduleCancelledEmailProps = {
  when: string;
  currentYear: number;
};

const SUBJECT = `${COACH_DISPLAY_NAME} cancelled the check-in request`;
const CLOSING_LINE = "No check-in is planned for that hour.";

export function checkInScheduleCancelledSubject(): string {
  return SUBJECT;
}

export function CheckInScheduleCancelledEmail(
  props: CheckInScheduleCancelledEmailProps,
) {
  return (
    <HeroCardEmail content={contentOf(props)}>
      <HeroCardEmailClosingLine>{CLOSING_LINE}</HeroCardEmailClosingLine>
    </HeroCardEmail>
  );
}

export function checkInScheduleCancelledText(
  props: CheckInScheduleCancelledEmailProps,
): string {
  return heroCardEmailText(contentOf(props), {
    actionLines: [],
    closingLine: CLOSING_LINE,
  });
}

function contentOf(
  props: CheckInScheduleCancelledEmailProps,
): HeroCardEmailContent {
  return {
    subject: SUBJECT,
    eyebrow: "Check-in — cancelled",
    heading: "A request was cancelled.",
    subhead: `${COACH_DISPLAY_NAME} cancelled the check-in request.`,
    details: [{ label: "WHEN", value: props.when }],
    footerLine:
      "You received this email because your coach cancelled a check-in request on the Evoa site.",
    currentYear: props.currentYear,
  };
}
