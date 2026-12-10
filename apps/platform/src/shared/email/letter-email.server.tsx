import type { CSSProperties } from "react";

import { EMAIL_FRAME_STYLES } from "./email-frame-styles.server";
import {
  EmailBody,
  EmailContainer,
  EmailHead,
  EmailHeading,
  EmailHtml,
  EmailLink,
  EmailPreviewText,
  EmailSection,
  EmailText,
} from "./email-primitives.server";
import { EMAIL_COLORS, EMAIL_FONTS } from "./email-theme.server";

const heroSectionStyle: CSSProperties = {
  backgroundColor: EMAIL_COLORS.ink,
  padding: "48px 36px 28px",
  textAlign: "center",
};

const heroHeadingStyle: CSSProperties = {
  color: EMAIL_COLORS.white,
  fontFamily: EMAIL_FONTS.serif,
  fontSize: "40px",
  fontWeight: 500,
  letterSpacing: "-0.01em",
  lineHeight: 1.05,
  margin: 0,
};

const heroAccentRuleStyle: CSSProperties = {
  backgroundColor: EMAIL_COLORS.pinkOnDark,
  borderRadius: "2px",
  height: "2px",
  margin: "20px auto 0",
  width: "40px",
};

const letterSectionStyle: CSSProperties = {
  padding: "40px 36px 4px",
};

const letterParagraphStyle: CSSProperties = {
  color: EMAIL_COLORS.body,
  fontFamily: EMAIL_FONTS.sans,
  fontSize: "16px",
  fontWeight: 400,
  lineHeight: 1.65,
  margin: "0 0 18px",
};

const buttonSectionStyle: CSSProperties = {
  padding: "16px 36px 8px",
  textAlign: "center",
};

const actionButtonStyle: CSSProperties = {
  backgroundColor: EMAIL_COLORS.pink,
  borderRadius: "14px",
  color: EMAIL_COLORS.white,
  display: "inline-block",
  fontFamily: EMAIL_FONTS.sans,
  fontSize: "16px",
  fontWeight: 600,
  lineHeight: 1,
  padding: "18px 40px",
  textDecoration: "none",
};

const signoffSectionStyle: CSSProperties = {
  padding: "24px 36px 40px",
};

const signoffStyle: CSSProperties = {
  color: EMAIL_COLORS.ink,
  fontFamily: EMAIL_FONTS.serif,
  fontSize: "20px",
  fontStyle: "italic",
  fontWeight: 500,
  lineHeight: 1.4,
  margin: 0,
};

const footerLinkStyle: CSSProperties = {
  color: EMAIL_COLORS.muted,
  textDecoration: "underline",
  textUnderlineOffset: "2px",
};

export type LetterEmailCopy = {
  body: string;
  buttonLabel: string;
  greeting: string;
  heading: string;
  signoff: string;
  subject: string;
};

export type LetterEmailViewModel = {
  contactEmail: string;
  copy: LetterEmailCopy;
  currentYear: number;
  actionUrl: string;
};

export function LetterEmail({
  contactEmail,
  copy,
  currentYear,
  actionUrl,
}: LetterEmailViewModel) {
  return (
    <EmailHtml lang="en">
      <EmailHead>
        <title>{copy.subject}</title>
        <meta content="light only" name="color-scheme" />
        <meta content="light only" name="supported-color-schemes" />
      </EmailHead>
      <EmailBody style={EMAIL_FRAME_STYLES.body}>
        <EmailPreviewText>{copy.subject}</EmailPreviewText>
        <EmailContainer
          maxWidth={600}
          style={EMAIL_FRAME_STYLES.outerContainer}
        >
          <EmailSection style={EMAIL_FRAME_STYLES.wordmarkSection}>
            <EmailText style={EMAIL_FRAME_STYLES.wordmark}>EVOA</EmailText>
            <EmailText style={EMAIL_FRAME_STYLES.wordmarkSub}>
              Coaching for women
            </EmailText>
          </EmailSection>

          <EmailContainer maxWidth={568} style={EMAIL_FRAME_STYLES.card}>
            <EmailSection style={heroSectionStyle}>
              <EmailHeading level="h1" style={heroHeadingStyle}>
                {copy.heading}
              </EmailHeading>
              <div style={heroAccentRuleStyle} />
            </EmailSection>

            <EmailSection style={letterSectionStyle}>
              <EmailText style={letterParagraphStyle}>
                {copy.greeting}
              </EmailText>
              <EmailText style={letterParagraphStyle}>{copy.body}</EmailText>
            </EmailSection>

            <EmailSection style={buttonSectionStyle}>
              <EmailLink href={actionUrl} style={actionButtonStyle}>
                {copy.buttonLabel}
              </EmailLink>
            </EmailSection>

            <EmailSection style={signoffSectionStyle}>
              <EmailText style={signoffStyle}>{copy.signoff}</EmailText>
            </EmailSection>
          </EmailContainer>

          <EmailSection style={EMAIL_FRAME_STYLES.footerSection}>
            <EmailText style={EMAIL_FRAME_STYLES.footerLine}>
              <EmailLink
                href={`mailto:${contactEmail}`}
                style={footerLinkStyle}
              >
                Contact
              </EmailLink>
            </EmailText>
            <EmailText style={EMAIL_FRAME_STYLES.footerCredit}>
              © {currentYear} Evoa Fitness
            </EmailText>
          </EmailSection>
        </EmailContainer>
      </EmailBody>
    </EmailHtml>
  );
}

export function renderLetterEmailText({
  actionUrl,
  contactEmail,
  copy,
  currentYear,
}: LetterEmailViewModel): string {
  return [
    copy.heading,
    "",
    copy.greeting,
    copy.body,
    "",
    `${copy.buttonLabel}: ${actionUrl}`,
    "",
    copy.signoff,
    "",
    `Contact: ${contactEmail}`,
    `© ${currentYear} Evoa Fitness`,
  ].join("\n");
}
