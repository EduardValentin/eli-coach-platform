import {
  HeroCardEmail,
  HeroCardEmailActionSection,
  HeroCardEmailClosingLine,
  heroCardEmailText,
  type HeroCardEmailContent,
} from "~/shared/email/index.server";

export type CheckInSeriesStoppedEmailProps = {
  coachName: string;
  when: string;
  checkInsUrl: string;
  currentYear: number;
};

const BUTTON_LABEL = "See your check-ins";
const CLOSING_LINE = "Your coach will arrange any next check-in with you.";

export function checkInSeriesStoppedSubject({
  coachName,
}: Pick<CheckInSeriesStoppedEmailProps, "coachName">): string {
  return `${coachName} stopped your weekly check-in`;
}

export function CheckInSeriesStoppedEmail(
  props: CheckInSeriesStoppedEmailProps,
) {
  return (
    <HeroCardEmail content={contentOf(props)}>
      <HeroCardEmailActionSection
        href={props.checkInsUrl}
        label={BUTTON_LABEL}
      />
      <HeroCardEmailClosingLine>{CLOSING_LINE}</HeroCardEmailClosingLine>
    </HeroCardEmail>
  );
}

export function checkInSeriesStoppedText(
  props: CheckInSeriesStoppedEmailProps,
): string {
  return heroCardEmailText(contentOf(props), {
    actionLines: [`${BUTTON_LABEL}: ${props.checkInsUrl}`],
    closingLine: CLOSING_LINE,
  });
}

function contentOf(
  props: CheckInSeriesStoppedEmailProps,
): HeroCardEmailContent {
  return {
    subject: checkInSeriesStoppedSubject(props),
    eyebrow: "Check-in — weekly",
    heading: "Your weekly check-in has stopped.",
    subhead: `${props.coachName} cancelled every week still to come.`,
    details: [{ label: "WHEN", value: props.when }],
    footerLine:
      "You received this email because your coach stopped your weekly check-in on the Evoa site.",
    currentYear: props.currentYear,
  };
}
