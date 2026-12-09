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
} from './_primitives';

export type WaitlistReducedPricing = 'offered' | 'not-offered';

export type WaitlistConfirmationProps = {
  confirmationUrl: string;
  reducedPricing: WaitlistReducedPricing;
  contactEmail?: string;
  unsubscribeUrl?: string;
};

export const WAITLIST_CONFIRMATION_SUBJECT = 'Confirm your email to join the Eli waitlist';

const DEFAULT_CONTACT_EMAIL = 'contact@evoa.fit';

const PREVIEW_TEXT = 'Confirm your email to join the Eli waitlist.';
const EYEBROW = 'Waitlist';
const HEADING = 'One more step.';
const SUBHEAD = 'Confirm your email to join the waitlist.';
const INTRO_PARAGRAPH =
  'Thanks for signing up. Press the button below, then confirm on the page that opens. That finishes your signup.';
const REDUCED_PRICING_PARAGRAPH =
  "Reduced-price spots go to the first people who confirm, so don't leave it too long.";
const BUTTON_LABEL = 'Confirm my email';
const PLAIN_LINK_LEAD = 'Button not working? Copy this link into your browser:';
const VALIDITY_LINE = 'This link works for 30 days.';
const SIGNOFF = '— Eli';
const NOT_YOU_LINE = "Didn't sign up? Ignore this email and nothing happens.";

const BRAND = {
  pink: '#C81D6B',
  pinkOnDark: '#E03A7E',
  ink: '#121212',
  body: '#4A4A4A',
  muted: '#616161',
  faint: '#6E6D6D',
  page: '#F4EFEC',
  cardBorder: '#EFE6E2',
  white: '#FFFFFF',
};

const FONT_SERIF =
  '"Playfair Display", Georgia, "Times New Roman", Times, serif';
const FONT_SANS =
  '"DM Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif';

export function WaitlistConfirmation({
  confirmationUrl,
  reducedPricing,
  contactEmail = DEFAULT_CONTACT_EMAIL,
  unsubscribeUrl = '#',
}: WaitlistConfirmationProps) {
  const paragraphs =
    reducedPricing === 'offered'
      ? [INTRO_PARAGRAPH, REDUCED_PRICING_PARAGRAPH]
      : [INTRO_PARAGRAPH];

  return (
    <EmailHtml lang="en">
      <EmailHead>
        <title>{WAITLIST_CONFIRMATION_SUBJECT}</title>
        <meta name="color-scheme" content="light only" />
        <meta name="supported-color-schemes" content="light only" />
      </EmailHead>
      <EmailBody style={bodyStyle}>
        <EmailPreviewText>{PREVIEW_TEXT}</EmailPreviewText>
        <EmailContainer style={outerContainerStyle} maxWidth={600}>
          <EmailSection style={wordmarkSectionStyle}>
            <EmailText style={wordmarkStyle}>EVOA</EmailText>
            <EmailText style={wordmarkSubStyle}>Coaching for women</EmailText>
          </EmailSection>

          <EmailContainer style={cardStyle} maxWidth={568}>
            <EmailSection style={heroSectionStyle}>
              <EmailText style={heroEyebrowStyle}>{EYEBROW.toUpperCase()}</EmailText>
              <EmailHeading level="h1" style={heroHeadingStyle}>
                {HEADING}
              </EmailHeading>
              <div style={heroAccentRuleStyle} />
              <EmailText style={heroSubheadStyle}>{SUBHEAD}</EmailText>
            </EmailSection>

            <EmailSection style={letterSectionStyle}>
              {paragraphs.map((paragraph) => (
                <EmailText key={paragraph} style={letterParagraphStyle}>
                  {paragraph}
                </EmailText>
              ))}
            </EmailSection>

            <EmailSection style={buttonSectionStyle}>
              <EmailLink href={confirmationUrl} style={confirmButtonStyle}>
                {BUTTON_LABEL}
              </EmailLink>
              <EmailText style={plainLinkStyle}>
                {PLAIN_LINK_LEAD}
                <br />
                <EmailLink href={confirmationUrl} style={plainLinkAnchorStyle}>
                  {confirmationUrl}
                </EmailLink>
              </EmailText>
              <EmailText style={validityStyle}>{VALIDITY_LINE}</EmailText>
              <EmailText style={signoffStyle}>{SIGNOFF}</EmailText>
            </EmailSection>

            <EmailDivider style={dividerStyle} />

            <EmailSection style={reassuranceSectionStyle}>
              <EmailText style={reassuranceTextStyle}>{NOT_YOU_LINE}</EmailText>
              <EmailText style={contactLineStyle}>
                Questions? Reply to this email or write to{' '}
                <EmailLink href={`mailto:${contactEmail}`} style={contactLinkStyle}>
                  {contactEmail}
                </EmailLink>
                .
              </EmailText>
            </EmailSection>
          </EmailContainer>

          <EmailSection style={footerSectionStyle}>
            <EmailText style={footerLineStyle}>
              You received this email because you joined the waitlist for Eli's
              coaching program.
            </EmailText>
            <EmailText style={footerLineStyle}>
              <EmailLink href={unsubscribeUrl} style={footerLinkStyle}>
                Unsubscribe
              </EmailLink>
              {'  ·  '}
              <EmailLink href={`mailto:${contactEmail}`} style={footerLinkStyle}>
                Contact
              </EmailLink>
            </EmailText>
            <EmailText style={footerCreditStyle}>
              © {new Date().getFullYear()} Evoa Fitness
            </EmailText>
          </EmailSection>
        </EmailContainer>
      </EmailBody>
    </EmailHtml>
  );
}

WaitlistConfirmation.PreviewProps = {
  confirmationUrl: 'https://evoa.fit/waitlist/confirm#preview',
  reducedPricing: 'offered',
} satisfies WaitlistConfirmationProps;

export default WaitlistConfirmation;

const bodyStyle: React.CSSProperties = {
  margin: 0,
  padding: 0,
  width: '100%',
  backgroundColor: BRAND.page,
  fontFamily: FONT_SANS,
  WebkitFontSmoothing: 'antialiased',
  MozOsxFontSmoothing: 'grayscale',
};

const outerContainerStyle: React.CSSProperties = {
  width: '100%',
  maxWidth: '600px',
  margin: '0 auto',
  padding: '32px 16px 48px',
};

const wordmarkSectionStyle: React.CSSProperties = {
  textAlign: 'center',
  padding: '4px 0 24px',
};

const wordmarkStyle: React.CSSProperties = {
  margin: 0,
  fontFamily: FONT_SERIF,
  fontSize: '22px',
  fontWeight: 500,
  letterSpacing: '0.32em',
  color: BRAND.ink,
  lineHeight: 1.1,
};

const wordmarkSubStyle: React.CSSProperties = {
  margin: '6px 0 0',
  fontFamily: FONT_SANS,
  fontSize: '11px',
  letterSpacing: '0.22em',
  textTransform: 'uppercase',
  color: BRAND.muted,
  lineHeight: 1.4,
};

const cardStyle: React.CSSProperties = {
  width: '100%',
  maxWidth: '568px',
  margin: '0 auto',
  backgroundColor: BRAND.white,
  borderRadius: '20px',
  border: `1px solid ${BRAND.cardBorder}`,
  overflow: 'hidden',
};

const heroSectionStyle: React.CSSProperties = {
  backgroundColor: BRAND.ink,
  padding: '48px 36px 44px',
  textAlign: 'center',
};

const heroEyebrowStyle: React.CSSProperties = {
  margin: 0,
  fontFamily: FONT_SANS,
  fontSize: '11px',
  letterSpacing: '0.22em',
  color: BRAND.pinkOnDark,
  fontWeight: 600,
  lineHeight: 1.4,
};

const heroHeadingStyle: React.CSSProperties = {
  margin: '14px 0 0',
  fontFamily: FONT_SERIF,
  fontSize: '40px',
  lineHeight: 1.05,
  fontWeight: 500,
  color: BRAND.white,
  letterSpacing: '-0.01em',
};

const heroAccentRuleStyle: React.CSSProperties = {
  width: '40px',
  height: '2px',
  backgroundColor: BRAND.pinkOnDark,
  margin: '20px auto 18px',
  borderRadius: '2px',
};

const heroSubheadStyle: React.CSSProperties = {
  margin: 0,
  fontFamily: FONT_SANS,
  fontSize: '15px',
  lineHeight: 1.55,
  color: '#D9D9D9',
  fontWeight: 400,
  maxWidth: '420px',
  marginLeft: 'auto',
  marginRight: 'auto',
};

const letterSectionStyle: React.CSSProperties = {
  padding: '40px 36px 0',
};

const letterParagraphStyle: React.CSSProperties = {
  margin: '0 0 18px',
  fontFamily: FONT_SANS,
  fontSize: '16px',
  lineHeight: 1.65,
  color: BRAND.body,
  fontWeight: 400,
};

const buttonSectionStyle: React.CSSProperties = {
  padding: '6px 36px 36px',
  textAlign: 'center',
};

const confirmButtonStyle: React.CSSProperties = {
  display: 'inline-block',
  backgroundColor: BRAND.pink,
  color: BRAND.white,
  fontFamily: FONT_SANS,
  fontSize: '16px',
  fontWeight: 600,
  lineHeight: 1,
  padding: '18px 40px',
  borderRadius: '14px',
  textDecoration: 'none',
};

const plainLinkStyle: React.CSSProperties = {
  margin: '22px 0 0',
  fontFamily: FONT_SANS,
  fontSize: '13px',
  lineHeight: 1.55,
  color: BRAND.muted,
  fontWeight: 400,
};

const plainLinkAnchorStyle: React.CSSProperties = {
  color: BRAND.muted,
  textDecoration: 'underline',
  textUnderlineOffset: '2px',
  wordBreak: 'break-all',
};

const validityStyle: React.CSSProperties = {
  margin: '10px 0 0',
  fontFamily: FONT_SANS,
  fontSize: '14px',
  lineHeight: 1.55,
  color: BRAND.muted,
  fontWeight: 400,
};

const signoffStyle: React.CSSProperties = {
  margin: '28px 0 0',
  fontFamily: FONT_SERIF,
  fontSize: '20px',
  lineHeight: 1.4,
  color: BRAND.ink,
  fontWeight: 500,
  fontStyle: 'italic',
};

const dividerStyle: React.CSSProperties = {
  border: 'none',
  borderTop: `1px solid ${BRAND.cardBorder}`,
  margin: '0 36px',
  width: 'auto',
};

const reassuranceSectionStyle: React.CSSProperties = {
  padding: '28px 36px 36px',
  textAlign: 'center',
};

const reassuranceTextStyle: React.CSSProperties = {
  margin: '0 0 12px',
  fontFamily: FONT_SANS,
  fontSize: '14px',
  lineHeight: 1.55,
  color: BRAND.muted,
  fontWeight: 500,
};

const contactLineStyle: React.CSSProperties = {
  margin: 0,
  fontFamily: FONT_SANS,
  fontSize: '13px',
  lineHeight: 1.55,
  color: BRAND.muted,
  fontWeight: 400,
};

const contactLinkStyle: React.CSSProperties = {
  color: BRAND.pink,
  textDecoration: 'underline',
  textUnderlineOffset: '2px',
};

const footerSectionStyle: React.CSSProperties = {
  padding: '28px 24px 0',
  textAlign: 'center',
};

const footerLineStyle: React.CSSProperties = {
  margin: '0 0 8px',
  fontFamily: FONT_SANS,
  fontSize: '12px',
  lineHeight: 1.55,
  color: BRAND.faint,
  fontWeight: 400,
};

const footerLinkStyle: React.CSSProperties = {
  color: BRAND.muted,
  textDecoration: 'underline',
  textUnderlineOffset: '2px',
};

const footerCreditStyle: React.CSSProperties = {
  margin: '12px 0 0',
  fontFamily: FONT_SANS,
  fontSize: '11px',
  letterSpacing: '0.08em',
  color: BRAND.faint,
  fontWeight: 400,
};
