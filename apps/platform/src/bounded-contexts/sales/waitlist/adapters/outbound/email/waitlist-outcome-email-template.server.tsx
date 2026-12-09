import {
  EMAIL_COLORS,
  EMAIL_FONTS,
  EMAIL_FRAME_STYLES,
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
  nextStepTextStyle,
  nextStepsCardStyle,
  nextStepsEyebrowStyle,
  reassuranceTextStyle,
  signoffStyle,
} from "~/shared/email/index.server";
import type { CSSProperties } from "react";

import { WaitlistEmailFooter } from "./waitlist-email-footer.server";

export type WaitlistOutcomeEmailViewModel = {
  contactEmail: string;
  content: {
    bodyParagraphs: readonly string[];
    eyebrow: string;
    heading: string;
    previewText: string;
    reassurance: string;
    subhead: string;
  };
  currentYear: number;
  expectations: readonly string[];
  planLabel: string;
  unsubscribeUrl: string;
};

export function WaitlistOutcomeEmailTemplate({
  contactEmail,
  content,
  currentYear,
  expectations,
  planLabel,
  unsubscribeUrl,
}: WaitlistOutcomeEmailViewModel) {
  return (
    <EmailHtml lang="en">
      <EmailHead>
        <title>{content.previewText}</title>
        <meta content="light only" name="color-scheme" />
        <meta content="light only" name="supported-color-schemes" />
      </EmailHead>
      <EmailBody style={EMAIL_FRAME_STYLES.body}>
        <EmailPreviewText>{content.previewText}</EmailPreviewText>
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
                {content.eyebrow.toUpperCase()}
              </EmailText>
              <EmailHeading level="h1" style={heroHeadingStyle}>
                {content.heading}
              </EmailHeading>
              <div style={heroAccentRuleStyle} />
              <EmailText style={heroSubheadStyle}>{content.subhead}</EmailText>
              <EmailText style={heroPlanStyle}>{planLabel}</EmailText>
            </EmailSection>

            <EmailSection style={letterSectionStyle}>
              {content.bodyParagraphs.map((paragraph) => {
                const isSignoff = paragraph.startsWith("—");

                return (
                  <EmailText
                    key={paragraph}
                    style={isSignoff ? signoffStyle : letterParagraphStyle}
                  >
                    {paragraph}
                  </EmailText>
                );
              })}
            </EmailSection>

            <EmailSection style={expectationsOuterStyle}>
              <div style={nextStepsCardStyle}>
                <EmailText style={nextStepsEyebrowStyle}>
                  WHAT YOU CAN EXPECT
                </EmailText>
                {expectations.map((item, index) => (
                  <div key={item} style={expectationRowStyle}>
                    <EmailText style={expectationBulletStyle}>
                      0{index + 1}
                    </EmailText>
                    <EmailText style={nextStepTextStyle}>{item}</EmailText>
                  </div>
                ))}
              </div>
            </EmailSection>

            <EmailDivider style={dividerStyle} />

            <EmailSection style={closingReassuranceSectionStyle}>
              <EmailText style={reassuranceTextStyle}>
                {content.reassurance}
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

          <WaitlistEmailFooter
            contactEmail={contactEmail}
            currentYear={currentYear}
            unsubscribeUrl={unsubscribeUrl}
          />
        </EmailContainer>
      </EmailBody>
    </EmailHtml>
  );
}

const heroPlanStyle: CSSProperties = {
  border: `1px solid ${EMAIL_COLORS.pinkBorder}`,
  borderRadius: "999px",
  color: EMAIL_COLORS.white,
  display: "inline-block",
  fontFamily: EMAIL_FONTS.sans,
  fontSize: "12px",
  fontWeight: 600,
  letterSpacing: "0.08em",
  lineHeight: 1.4,
  margin: "20px 0 0",
  padding: "7px 14px",
  textTransform: "uppercase",
};

const letterSectionStyle: CSSProperties = {
  padding: "40px 36px 12px",
};

const expectationsOuterStyle: CSSProperties = {
  padding: "8px 24px 32px",
};

const expectationRowStyle: CSSProperties = {
  marginBottom: "14px",
};

const expectationBulletStyle: CSSProperties = {
  color: EMAIL_COLORS.pink,
  fontFamily: EMAIL_FONTS.serif,
  fontSize: "14px",
  fontWeight: 500,
  letterSpacing: "0.08em",
  lineHeight: 1,
  margin: "0 0 4px",
};
