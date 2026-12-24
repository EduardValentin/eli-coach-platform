import { COACH_DISPLAY_NAME } from "~/shared/brand";
import {
  LetterEmail,
  renderLetterEmailText,
  type LetterEmailViewModel,
} from "~/shared/email/index.server";
import { renderToStaticMarkup } from "react-dom/server";

type FormReminderEmailOptions = {
  clientFirstName: string;
  contactEmail: string;
  currentYear: number;
  formUrl: string;
};

export function createFormReminderEmailContent(
  options: FormReminderEmailOptions,
): {
  subject: string;
  html: string;
  text: string;
} {
  const viewModel: LetterEmailViewModel = {
    actionUrl: options.formUrl,
    contactEmail: options.contactEmail,
    copy: {
      body: "A quick nudge: I haven't had your check-in form yet. It only takes a few minutes, and it shows me how your plan is working for you.",
      buttonLabel: "Open your check-in form",
      greeting: `Hi ${options.clientFirstName},`,
      heading: "Your check-in form is still due",
      signoff: `— ${COACH_DISPLAY_NAME}`,
      subject: "Your check-in form is still due",
    },
    currentYear: options.currentYear,
  };

  return {
    html: `<!doctype html>${renderToStaticMarkup(<LetterEmail {...viewModel} />)}`,
    subject: viewModel.copy.subject,
    text: renderLetterEmailText(viewModel),
  };
}
