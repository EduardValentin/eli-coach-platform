import { LetterEmailLayout } from './_letterEmailLayout';

export type ProgramPublishedVariant = 'first' | 'later';

export type ProgramPublishedProps = {
  variant: ProgramPublishedVariant;
  clientName?: string;
  coachName?: string;
  contactEmail?: string;
  programUrl?: string;
};

const DEFAULT_CONTACT_EMAIL = 'contact@evoa.fit';
const DEFAULT_CLIENT_NAME = 'Jane';
const DEFAULT_COACH_NAME = 'Eli';
const BUTTON_LABEL = 'See your program';

const COPY = {
  first: {
    subject: () => 'Your program is ready',
    heading: 'Your program is ready',
    body: "I've built your program from your answers. It's in your portal now, week by week, with how to do each exercise.",
  },
  later: {
    subject: (coachName: string) => `${coachName} updated your program`,
    heading: 'Your program was updated',
    body: "I've made changes to your program. Your portal now shows the updated plan, so follow that one from here on.",
  },
} satisfies Record<
  ProgramPublishedVariant,
  { subject: (coachName: string) => string; heading: string; body: string }
>;

export function ProgramPublished({
  variant,
  clientName = DEFAULT_CLIENT_NAME,
  coachName = DEFAULT_COACH_NAME,
  contactEmail = DEFAULT_CONTACT_EMAIL,
  programUrl = `${window.location.origin}/portal/program`,
}: ProgramPublishedProps) {
  const copy = COPY[variant];

  return (
    <LetterEmailLayout
      subject={copy.subject(coachName)}
      heading={copy.heading}
      clientName={clientName}
      body={copy.body}
      buttonLabel={BUTTON_LABEL}
      buttonHref={programUrl}
      coachName={coachName}
      contactEmail={contactEmail}
    />
  );
}

ProgramPublished.PreviewProps = {
  variant: 'first',
} satisfies ProgramPublishedProps;

export default ProgramPublished;
