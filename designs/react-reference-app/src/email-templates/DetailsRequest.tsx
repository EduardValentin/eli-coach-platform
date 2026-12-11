import { LetterEmailLayout } from './_letterEmailLayout';

export type DetailsRequestProps = {
  clientName?: string;
  coachName?: string;
  contactEmail?: string;
  portalUrl?: string;
};

const DEFAULT_CONTACT_EMAIL = 'contact@evoa.fit';
const DEFAULT_CLIENT_NAME = 'Jane';
const DEFAULT_COACH_NAME = 'Eli';

const SUBJECT = 'Eli needs a few more details';
const HEADING = 'A few more details';
const BODY =
  "I've gone through your answers and need a few more details before I build your program. Open your portal and you'll see what I asked.";
const BUTTON_LABEL = 'Answer now';

export function DetailsRequest({
  clientName = DEFAULT_CLIENT_NAME,
  coachName = DEFAULT_COACH_NAME,
  contactEmail = DEFAULT_CONTACT_EMAIL,
  portalUrl = '/portal',
}: DetailsRequestProps) {
  return (
    <LetterEmailLayout
      subject={SUBJECT}
      heading={HEADING}
      clientName={clientName}
      body={BODY}
      buttonLabel={BUTTON_LABEL}
      buttonHref={portalUrl}
      coachName={coachName}
      contactEmail={contactEmail}
    />
  );
}

DetailsRequest.PreviewProps = {} satisfies DetailsRequestProps;

export default DetailsRequest;
