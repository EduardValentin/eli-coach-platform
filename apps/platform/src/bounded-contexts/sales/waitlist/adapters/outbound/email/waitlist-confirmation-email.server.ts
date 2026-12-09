import {
  CONFIRMATION_LINK_VALIDITY_DAYS,
  type WaitlistReducedPricing,
} from "~/bounded-contexts/sales/waitlist/domain/waitlist";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import {
  WaitlistConfirmationEmailTemplate,
  type WaitlistConfirmationEmailViewModel,
} from "./waitlist-confirmation-email-template.server";
import {
  createUnsubscribeMailto,
  waitlistEmailClosingText,
  type WaitlistEmailContent,
} from "./waitlist-email-footer.server";

type WaitlistConfirmationEmailOptions = {
  confirmationUrl: string;
  contactEmail: string;
  currentYear: number;
  privacyEmail: string;
  reducedPricing: WaitlistReducedPricing;
};

const waitlistConfirmationSubject =
  "Confirm your email to join the Eli waitlist";

const introParagraph =
  "Thanks for signing up. Press the button below, then confirm on the page that opens. That finishes your signup.";
const reducedPricingParagraph =
  "Reduced-price spots go to the first people who confirm, so don't leave it too long.";

const copy = {
  buttonLabel: "Confirm my email",
  eyebrow: "Waitlist",
  heading: "One more step.",
  notYouLine: "Didn't sign up? Ignore this email and nothing happens.",
  plainLinkLead: "Button not working? Copy this link into your browser:",
  previewText: "Confirm your email to join the Eli waitlist.",
  signoff: "— Eli",
  subhead: "Confirm your email to join the waitlist.",
  validityLine: `This link works for ${CONFIRMATION_LINK_VALIDITY_DAYS} days.`,
} as const satisfies WaitlistConfirmationEmailViewModel["copy"];

const paragraphsByReducedPricing: Record<
  WaitlistReducedPricing,
  readonly string[]
> = {
  offered: [introParagraph, reducedPricingParagraph],
  "not-offered": [introParagraph],
};

export function createWaitlistConfirmationEmailContent(
  options: WaitlistConfirmationEmailOptions,
): WaitlistEmailContent {
  const viewModel: WaitlistConfirmationEmailViewModel = {
    confirmationUrl: options.confirmationUrl,
    contactEmail: options.contactEmail,
    copy,
    currentYear: options.currentYear,
    paragraphs: paragraphsByReducedPricing[options.reducedPricing],
    subject: waitlistConfirmationSubject,
    unsubscribeUrl: createUnsubscribeMailto(options.privacyEmail),
  };

  return {
    html: `<!doctype html>${renderToStaticMarkup(
      createElement(WaitlistConfirmationEmailTemplate, viewModel),
    )}`,
    subject: waitlistConfirmationSubject,
    text: renderWaitlistConfirmationText(viewModel),
  };
}

function renderWaitlistConfirmationText(
  viewModel: WaitlistConfirmationEmailViewModel,
): string {
  return [
    viewModel.subject,
    "",
    viewModel.copy.heading,
    viewModel.copy.subhead,
    "",
    ...viewModel.paragraphs,
    "",
    `${viewModel.copy.buttonLabel}: ${viewModel.confirmationUrl}`,
    viewModel.copy.validityLine,
    "",
    viewModel.copy.signoff,
    "",
    viewModel.copy.notYouLine,
    ...waitlistEmailClosingText(viewModel),
  ].join("\n");
}
