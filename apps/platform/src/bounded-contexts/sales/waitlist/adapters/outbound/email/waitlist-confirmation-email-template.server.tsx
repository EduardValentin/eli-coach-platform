import {
  EMAIL_COLORS,
  EMAIL_FONTS,
  EMAIL_FRAME_STYLES,
  EMAIL_PRIMARY_BUTTON_STYLE,
  EmailBody,
  EmailContainer,
  EmailDivider,
  EmailHead,
  EmailHeading,
  EmailHtml,
  EmailLink,
  EmailPreviewText,
  EmailSection,
  EmailText,
  closingReassuranceSectionStyle,
  contactLineStyle,
  contactLinkStyle,
  dividerStyle,
  heroAccentRuleStyle,
  heroEyebrowStyle,
  heroHeadingStyle,
  heroSectionStyle,
  heroSubheadStyle,
  letterParagraphStyle,
  reassuranceTextStyle,
  signoffStyle,
} from "~/shared/email/index.server";
import type { CSSProperties } from "react";

export type WaitlistConfirmationEmailViewModel = {
  confirmationUrl: string;
  contactEmail: string;
  copy: {
    buttonLabel: string;
    eyebrow: string;
    heading: string;
    notYouLine: string;
    plainLinkLead: string;
    previewText: string;
    signoff: string;
    subhead: string;
    validityLine: string;
  };
  currentYear: number;
  paragraphs: readonly string[];
  subject: string;
  unsubscribeUrl: string;
};

export function WaitlistConfirmationEmailTemplate({
  confirmationUrl,
  contactEmail,
  copy,
  currentYear,
  paragraphs,
  subject,
  unsubscribeUrl,
}: WaitlistConfirmationEmailViewModel) {
  return (
    <EmailHtml lang="en">
      <EmailHead>
        <title>{subject}</title>
        <meta content="light only" name="color-scheme" />
        <meta content="light only" name="supported-color-schemes" />
      </EmailHead>
      <EmailBody style={EMAIL_FRAME_STYLES.body}>
        <EmailPreviewText>{copy.previewText}</EmailPreviewText>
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
              <EmailText style={heroEyebrowStyle}>
                {copy.eyebrow.toUpperCase()}
              </EmailText>
              <EmailHeading level="h1" style={heroHeadingStyle}>
                {copy.heading}
              </EmailHeading>
              <div style={heroAccentRuleStyle} />
              <EmailText style={heroSubheadStyle}>{copy.subhead}</EmailText>
            </EmailSection>

            <EmailSection style={letterSectionStyle}>
              {paragraphs.map((paragraph) => (
                <EmailText key={paragraph} style={letterParagraphStyle}>
                  {paragraph}
                </EmailText>
              ))}
            </EmailSection>

            <EmailSection style={buttonSectionStyle}>
              <EmailLink
                href={confirmationUrl}
                style={EMAIL_PRIMARY_BUTTON_STYLE}
              >
                {copy.buttonLabel}
              </EmailLink>
              <EmailText style={plainLinkStyle}>
                {copy.plainLinkLead}
                <br />
                <EmailLink href={confirmationUrl} style={plainLinkAnchorStyle}>
                  {confirmationUrl}
                </EmailLink>
              </EmailText>
              <EmailText style={validityStyle}>{copy.validityLine}</EmailText>
              <EmailText style={closingSignoffStyle}>{copy.signoff}</EmailText>
            </EmailSection>

            <EmailDivider style={dividerStyle} />

            <EmailSection style={closingReassuranceSectionStyle}>
              <EmailText style={reassuranceTextStyle}>
                {copy.notYouLine}
              </EmailText>
              <EmailText style={contactLineStyle}>
                Questions? Reply to this email or write to{" "}
                <EmailLink
                  href={`mailto:${contactEmail}`}
                  style={contactLinkStyle}
                >
                  {contactEmail}
                </EmailLink>
                .
              </EmailText>
            </EmailSection>
          </EmailContainer>

          <EmailSection style={EMAIL_FRAME_STYLES.footerSection}>
            <EmailText style={EMAIL_FRAME_STYLES.footerLine}>
              You received this email because you joined the waitlist for
              Eli&apos;s coaching program.
            </EmailText>
            <EmailText style={EMAIL_FRAME_STYLES.footerLine}>
              <EmailLink href={unsubscribeUrl} style={footerLinkStyle}>
                Unsubscribe
              </EmailLink>
              {"  ·  "}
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

const letterSectionStyle: CSSProperties = {
  padding: "40px 36px 0",
};

const buttonSectionStyle: CSSProperties = {
  padding: "6px 36px 36px",
  textAlign: "center",
};

const plainLinkStyle: CSSProperties = {
  color: EMAIL_COLORS.muted,
  fontFamily: EMAIL_FONTS.sans,
  fontSize: "13px",
  fontWeight: 400,
  lineHeight: 1.55,
  margin: "22px 0 0",
};

const plainLinkAnchorStyle: CSSProperties = {
  color: EMAIL_COLORS.muted,
  textDecoration: "underline",
  textUnderlineOffset: "2px",
  wordBreak: "break-all",
};

const validityStyle: CSSProperties = {
  color: EMAIL_COLORS.muted,
  fontFamily: EMAIL_FONTS.sans,
  fontSize: "14px",
  fontWeight: 400,
  lineHeight: 1.55,
  margin: "10px 0 0",
};

const closingSignoffStyle: CSSProperties = {
  ...signoffStyle,
  margin: "28px 0 0",
};

const footerLinkStyle: CSSProperties = {
  color: EMAIL_COLORS.muted,
  textDecoration: "underline",
  textUnderlineOffset: "2px",
};
