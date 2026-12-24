import {
  HeroCardEmail,
  HeroCardEmailActionSection,
  heroCardEmailText,
  type HeroCardEmailContent,
} from "~/shared/email/index.server";

import type { FormSentNotice } from "~/bounded-contexts/programs/check-in-forms/domain/form-sent-notice";

export type FormSentEmailProps = Pick<FormSentNotice, "clientName" | "pain"> & {
  when: string;
  formUrl: string;
  currentYear: number;
};

const BUTTON_LABEL = "Open her check-in form";

export function formSentSubject({
  clientName,
}: Pick<FormSentEmailProps, "clientName">): string {
  return `${whoOf(clientName)} sent her check-in form`;
}

export function FormSentEmail(props: FormSentEmailProps) {
  return (
    <HeroCardEmail content={contentOf(props)}>
      <HeroCardEmailActionSection href={props.formUrl} label={BUTTON_LABEL} />
    </HeroCardEmail>
  );
}

export function formSentText(props: FormSentEmailProps): string {
  return heroCardEmailText(contentOf(props), {
    actionLines: [`${BUTTON_LABEL}: ${props.formUrl}`],
  });
}

function contentOf(props: FormSentEmailProps): HeroCardEmailContent {
  return {
    subject: formSentSubject(props),
    eyebrow: "Check-in form — sent",
    heading: "A new check-in form.",
    subhead: "Here is who sent it and when.",
    details: [
      { label: "WHO", value: whoOf(props.clientName) },
      { label: "WHEN", value: props.when },
      ...(props.pain === "reported"
        ? [{ label: "PAIN", value: "She reported pain or discomfort." }]
        : []),
    ],
    footerLine:
      "You received this email because a client sent a check-in form on the Evoa site.",
    currentYear: props.currentYear,
  };
}

function whoOf(clientName: string): string {
  return clientName === "" ? "Your client" : clientName;
}
