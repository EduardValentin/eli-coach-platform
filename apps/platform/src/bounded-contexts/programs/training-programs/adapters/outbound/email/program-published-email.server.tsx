import { COACH_DISPLAY_NAME } from "~/shared/brand";
import {
  LetterEmail,
  type LetterEmailCopy,
  type LetterEmailViewModel,
} from "~/shared/email/index.server";
import { renderToStaticMarkup } from "react-dom/server";

import type { ProgramPublicationOrder } from "~/bounded-contexts/programs/training-programs/domain/program";

type ProgramPublishedEmailOptions = {
  clientFirstName: string;
  contactEmail: string;
  currentYear: number;
  programUrl: string;
  publication: ProgramPublicationOrder;
};

const PUBLICATION_COPY = {
  first: {
    body: "I've built your program from your answers. It's in your portal now, week by week, with how to do each exercise.",
    heading: "Your program is ready",
    subject: "Your program is ready",
  },
  later: {
    body: "I've made changes to your program. Your portal now shows the updated plan, so follow that one from here on.",
    heading: "Your program was updated",
    subject: `${COACH_DISPLAY_NAME} updated your program`,
  },
} satisfies Record<
  ProgramPublicationOrder,
  Pick<LetterEmailCopy, "body" | "heading" | "subject">
>;

export function createProgramPublishedEmailContent(
  options: ProgramPublishedEmailOptions,
): { subject: string; html: string; text: string } {
  const viewModel: LetterEmailViewModel = {
    actionUrl: options.programUrl,
    contactEmail: options.contactEmail,
    copy: {
      ...PUBLICATION_COPY[options.publication],
      buttonLabel: "See your program",
      greeting: `Hi ${options.clientFirstName},`,
      signoff: `— ${COACH_DISPLAY_NAME}`,
    },
    currentYear: options.currentYear,
  };

  return {
    html: `<!doctype html>${renderToStaticMarkup(<LetterEmail {...viewModel} />)}`,
    subject: viewModel.copy.subject,
    text: renderText(viewModel),
  };
}

function renderText({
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
