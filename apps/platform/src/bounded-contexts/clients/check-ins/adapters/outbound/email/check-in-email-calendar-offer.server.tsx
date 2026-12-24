import {
  attachmentLineStyle,
  calendarLineStyle,
  calendarLinkStyle,
  EmailLink,
  EmailText,
} from "~/shared/email/index.server";

const CALENDAR_LABEL = "Add to Google Calendar";
const ATTACHMENT_LINE =
  "A calendar file is attached to this email, so you can add the check-in to any calendar you use.";

export function CheckInEmailCalendarOffer({
  googleCalendarUrl,
}: {
  googleCalendarUrl: string;
}) {
  return (
    <>
      <EmailText style={calendarLineStyle}>
        <EmailLink href={googleCalendarUrl} style={calendarLinkStyle}>
          {CALENDAR_LABEL}
        </EmailLink>
      </EmailText>
      <EmailText style={attachmentLineStyle}>{ATTACHMENT_LINE}</EmailText>
    </>
  );
}

export function checkInEmailCalendarOfferLines(
  googleCalendarUrl: string,
): string[] {
  return [`${CALENDAR_LABEL}: ${googleCalendarUrl}`, ATTACHMENT_LINE];
}
