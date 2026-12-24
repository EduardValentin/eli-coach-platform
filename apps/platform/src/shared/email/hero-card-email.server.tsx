import type { ReactNode } from "react";

import {
  EMAIL_FRAME_STYLES,
  EMAIL_PRIMARY_BUTTON_STYLE,
} from "./email-frame-styles.server";
import {
  heroAccentRuleStyle,
  heroEyebrowStyle,
  heroHeadingStyle,
  heroSectionStyle,
  heroSubheadStyle,
} from "./email-letter-styles.server";
import {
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
} from "./email-primitives.server";
import {
  buttonSectionStyle,
  cardEndStyle,
  closingSectionStyle,
  closingTextStyle,
  detailsCardStyle,
  detailsEyebrowStyle,
  detailsOuterStyle,
  detailsValueStyle,
  dividerStyle,
} from "./hero-card-email-styles.server";

type HeroCardEmailDetail = { label: string; value: string };

export type HeroCardEmailContent = {
  subject: string;
  eyebrow: string;
  heading: string;
  subhead: string;
  details: readonly HeroCardEmailDetail[];
  footerLine: string;
  currentYear: number;
};

type HeroCardEmailTextEnding = {
  actionLines: readonly string[];
  closingLine?: string;
};

type HeroCardEmailProps = {
  content: HeroCardEmailContent;
  children: ReactNode;
};

type HeroCardEmailActionSectionProps = {
  href: string;
  label: string;
  children?: ReactNode;
};

export function HeroCardEmail({ content, children }: HeroCardEmailProps) {
  return (
    <EmailHtml lang="en">
      <EmailHead>
        <title>{content.subject}</title>
        <meta content="light only" name="color-scheme" />
        <meta content="light only" name="supported-color-schemes" />
      </EmailHead>
      <EmailBody style={EMAIL_FRAME_STYLES.body}>
        <EmailPreviewText>{content.subject}</EmailPreviewText>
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
            </EmailSection>

            <EmailSection style={detailsOuterStyle}>
              <div style={detailsCardStyle}>
                {content.details.map((detail) => (
                  <div key={detail.label}>
                    <EmailText style={detailsEyebrowStyle}>
                      {detail.label}
                    </EmailText>
                    <EmailText style={detailsValueStyle}>
                      {detail.value}
                    </EmailText>
                  </div>
                ))}
              </div>
            </EmailSection>

            {children}

            <div style={cardEndStyle} />
          </EmailContainer>

          <EmailSection style={EMAIL_FRAME_STYLES.footerSection}>
            <EmailText style={EMAIL_FRAME_STYLES.footerLine}>
              {content.footerLine}
            </EmailText>
            <EmailText style={EMAIL_FRAME_STYLES.footerCredit}>
              © {content.currentYear} Evoa Fitness
            </EmailText>
          </EmailSection>
        </EmailContainer>
      </EmailBody>
    </EmailHtml>
  );
}

export function HeroCardEmailActionSection({
  href,
  label,
  children,
}: HeroCardEmailActionSectionProps) {
  return (
    <EmailSection style={buttonSectionStyle}>
      <EmailLink href={href} style={EMAIL_PRIMARY_BUTTON_STYLE}>
        {label}
      </EmailLink>
      {children}
    </EmailSection>
  );
}

export function HeroCardEmailClosingLine({ children }: { children: string }) {
  return (
    <>
      <EmailDivider style={dividerStyle} />
      <EmailSection style={closingSectionStyle}>
        <EmailText style={closingTextStyle}>{children}</EmailText>
      </EmailSection>
    </>
  );
}

export function heroCardEmailText(
  content: HeroCardEmailContent,
  ending: HeroCardEmailTextEnding,
): string {
  const blocks = [
    [content.heading, content.subhead],
    content.details.map(({ label, value }) => `${label}: ${value}`),
    ending.actionLines,
    ending.closingLine ? [ending.closingLine] : [],
    [content.footerLine, `© ${content.currentYear} Evoa Fitness`],
  ];

  return blocks
    .filter((lines) => lines.length > 0)
    .map((lines) => lines.join("\n"))
    .join("\n\n");
}
