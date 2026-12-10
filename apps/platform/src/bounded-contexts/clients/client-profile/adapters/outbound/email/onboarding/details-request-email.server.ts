import { COACH_DISPLAY_NAME } from "~/shared/brand";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import {
  LetterEmail,
  renderLetterEmailText,
  type LetterEmailCopy,
  type LetterEmailViewModel,
} from "~/shared/email/index.server";

export type DetailsRequestEmailContent = {
  html: string;
  subject: string;
  text: string;
};

type DetailsRequestEmailOptions = {
  contactEmail: string;
  currentYear: number;
  firstName: string;
  portalUrl: string;
};

function detailsRequestCopy(firstName: string): LetterEmailCopy {
  return {
    body: "I've gone through your answers and need a few more details before I build your program. Open your portal and you'll see what I asked.",
    buttonLabel: "Answer now",
    greeting: `Hi ${firstName},`,
    heading: "A few more details",
    signoff: `— ${COACH_DISPLAY_NAME}`,
    subject: `${COACH_DISPLAY_NAME} needs a few more details`,
  };
}

export function createDetailsRequestEmailContent(
  options: DetailsRequestEmailOptions,
): DetailsRequestEmailContent {
  const viewModel: LetterEmailViewModel = {
    contactEmail: options.contactEmail,
    copy: detailsRequestCopy(options.firstName),
    currentYear: options.currentYear,
    actionUrl: options.portalUrl,
  };

  return {
    html: `<!doctype html>${renderToStaticMarkup(
      createElement(LetterEmail, viewModel),
    )}`,
    subject: viewModel.copy.subject,
    text: renderLetterEmailText(viewModel),
  };
}
