import {
  HeroCardEmail,
  HeroCardEmailClosingLine,
  heroCardEmailText,
  type HeroCardEmailContent,
} from "~/shared/email/index.server";

export type CheckInCancelledEmailProps = {
  who: string;
  when: string;
  currentYear: number;
};

const CLOSING_LINE = "That hour is free again.";

export function checkInCancelledSubject({
  who,
}: Pick<CheckInCancelledEmailProps, "who">): string {
  return `${who} cancelled the check-in`;
}

export function CheckInCancelledEmail(props: CheckInCancelledEmailProps) {
  return (
    <HeroCardEmail content={contentOf(props)}>
      <HeroCardEmailClosingLine>{CLOSING_LINE}</HeroCardEmailClosingLine>
    </HeroCardEmail>
  );
}

export function checkInCancelledText(
  props: CheckInCancelledEmailProps,
): string {
  return heroCardEmailText(contentOf(props), {
    actionLines: [],
    closingLine: CLOSING_LINE,
  });
}

function contentOf(props: CheckInCancelledEmailProps): HeroCardEmailContent {
  return {
    subject: checkInCancelledSubject(props),
    eyebrow: "Check-in — cancelled",
    heading: "A check-in was cancelled.",
    subhead: "Here is who cancelled it and when.",
    details: [
      { label: "WHO", value: props.who },
      { label: "WHEN", value: props.when },
    ],
    footerLine:
      "You received this email because a check-in you had planned was cancelled on the Evoa site.",
    currentYear: props.currentYear,
  };
}
