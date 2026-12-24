import { COACH_DISPLAY_NAME } from "~/shared/brand";
import {
  LetterEmail,
  renderLetterEmailText,
  type LetterEmailViewModel,
} from "~/shared/email/index.server";
import { renderToStaticMarkup } from "react-dom/server";

type FormDueEmailOptions = {
  clientFirstName: string;
  contactEmail: string;
  currentYear: number;
  formUrl: string;
};

export function createFormDueEmailContent(options: FormDueEmailOptions): {
  subject: string;
  html: string;
  text: string;
} {
  const viewModel: LetterEmailViewModel = {
    actionUrl: options.formUrl,
    contactEmail: options.contactEmail,
    copy: {
      body: "It's time for your check-in form. Tell me how your training, food and energy have been, so I can see how your plan is working for you.",
      buttonLabel: "Open your check-in form",
      greeting: `Hi ${options.clientFirstName},`,
      heading: "Your check-in form is due",
      signoff: `— ${COACH_DISPLAY_NAME}`,
      subject: "Your check-in form is due",
    },
    currentYear: options.currentYear,
  };

  return {
    html: `<!doctype html>${renderToStaticMarkup(<LetterEmail {...viewModel} />)}`,
    subject: viewModel.copy.subject,
    text: renderLetterEmailText(viewModel),
  };
}
