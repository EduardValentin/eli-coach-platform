import {
  HeroCardEmail,
  HeroCardEmailClosingLine,
  heroCardEmailText,
  type HeroCardEmailContent,
} from "~/shared/email/index.server";

export type CheckInWithdrawnEmailProps = {
  clientName: string;
  when: string;
  currentYear: number;
};

const CLOSING_LINE = "That hour is free again.";

export function checkInWithdrawnSubject({
  clientName,
}: Pick<CheckInWithdrawnEmailProps, "clientName">): string {
  return `${clientName} withdrew the check-in request`;
}

export function CheckInWithdrawnEmail(props: CheckInWithdrawnEmailProps) {
  return (
    <HeroCardEmail content={contentOf(props)}>
      <HeroCardEmailClosingLine>{CLOSING_LINE}</HeroCardEmailClosingLine>
    </HeroCardEmail>
  );
}

export function checkInWithdrawnText(
  props: CheckInWithdrawnEmailProps,
): string {
  return heroCardEmailText(contentOf(props), {
    actionLines: [],
    closingLine: CLOSING_LINE,
  });
}

function contentOf(props: CheckInWithdrawnEmailProps): HeroCardEmailContent {
  return {
    subject: checkInWithdrawnSubject(props),
    eyebrow: "Check-in — withdrawn",
    heading: "A request was withdrawn.",
    subhead: `${props.clientName} withdrew the check-in request.`,
    details: [{ label: "WHEN", value: props.when }],
    footerLine:
      "You received this email because a client withdrew a check-in request on the Evoa site.",
    currentYear: props.currentYear,
  };
}
