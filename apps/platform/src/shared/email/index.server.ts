export type { CalendarEvent } from "./calendar-invite.server";
export {
  buildCalendarInvite,
  buildGoogleCalendarUrl,
} from "./calendar-invite.server";
export { createProductEmailAdapter } from "./create-product-email-adapter.server";
export { InMemoryProductEmailAdapter } from "./in-memory-product-email-adapter.server";
export type {
  EmailAttachment,
  ProductEmailPort,
  ProductEmailCommand,
} from "./product-email-port.server";
export {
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
export {
  EMAIL_FRAME_STYLES,
  EMAIL_PRIMARY_BUTTON_STYLE,
} from "./email-frame-styles.server";
export { EMAIL_COLORS, EMAIL_FONTS } from "./email-theme.server";
export {
  contactLineStyle,
  contactLinkStyle,
  dividerStyle,
  heroAccentRuleStyle,
  heroEyebrowStyle,
  heroHeadingStyle,
  heroSectionStyle,
  heroSubheadStyle,
  closingReassuranceSectionStyle,
  letterParagraphStyle,
  letterSectionStyle,
  nextStepsCardStyle,
  nextStepsEyebrowStyle,
  nextStepsOuterStyle,
  nextStepTextStyle,
  reassuranceTextStyle,
  signoffStyle,
} from "./email-letter-styles.server";
export { LetterEmail, renderLetterEmailText } from "./letter-email.server";
export type {
  LetterEmailCopy,
  LetterEmailViewModel,
} from "./letter-email.server";
export {
  HeroCardEmail,
  HeroCardEmailActionSection,
  HeroCardEmailClosingLine,
  heroCardEmailText,
} from "./hero-card-email.server";
export type { HeroCardEmailContent } from "./hero-card-email.server";
export {
  attachmentLineStyle,
  calendarLineStyle,
  calendarLinkStyle,
} from "./hero-card-email-styles.server";
