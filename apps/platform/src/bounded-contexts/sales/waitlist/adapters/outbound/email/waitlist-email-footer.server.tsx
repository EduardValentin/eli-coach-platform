import {
  EMAIL_COLORS,
  EMAIL_FRAME_STYLES,
  EmailLink,
  EmailSection,
  EmailText,
} from "~/shared/email/index.server";
import type { CSSProperties, ReactElement } from "react";

export type WaitlistEmailContent = {
  html: string;
  subject: string;
  text: string;
};

type WaitlistEmailFooterProps = {
  contactEmail: string;
  currentYear: number;
  unsubscribeUrl: string;
};

export function createUnsubscribeMailto(privacyEmail: string): string {
  const subject = encodeURIComponent("Unsubscribe from Eli waitlist emails");

  return `mailto:${privacyEmail}?subject=${subject}`;
}

export function waitlistEmailClosingText(
  footer: WaitlistEmailFooterProps,
): readonly string[] {
  return [
    `Questions? Reply to this email or write to ${footer.contactEmail}.`,
    "",
    "You received this email because you joined the waitlist for Eli's coaching program.",
    `Unsubscribe: ${footer.unsubscribeUrl}`,
    `Contact: mailto:${footer.contactEmail}`,
    `© ${footer.currentYear} Evoa Fitness`,
  ];
}

export function WaitlistEmailFooter({
  contactEmail,
  currentYear,
  unsubscribeUrl,
}: WaitlistEmailFooterProps): ReactElement {
  return (
    <EmailSection style={EMAIL_FRAME_STYLES.footerSection}>
      <EmailText style={EMAIL_FRAME_STYLES.footerLine}>
        You received this email because you joined the waitlist for Eli&apos;s
        coaching program.
      </EmailText>
      <EmailText style={EMAIL_FRAME_STYLES.footerLine}>
        <EmailLink href={unsubscribeUrl} style={footerLinkStyle}>
          Unsubscribe
        </EmailLink>
        {"  ·  "}
        <EmailLink href={`mailto:${contactEmail}`} style={footerLinkStyle}>
          Contact
        </EmailLink>
      </EmailText>
      <EmailText style={EMAIL_FRAME_STYLES.footerCredit}>
        © {currentYear} Evoa Fitness
      </EmailText>
    </EmailSection>
  );
}

const footerLinkStyle: CSSProperties = {
  color: EMAIL_COLORS.muted,
  textDecoration: "underline",
  textUnderlineOffset: "2px",
};
