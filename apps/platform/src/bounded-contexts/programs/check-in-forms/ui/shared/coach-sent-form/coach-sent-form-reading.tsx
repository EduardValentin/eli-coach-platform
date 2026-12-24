import { useCalendarDayTimeZone } from "~/shared/design-system/lib";
import { buttonVariants } from "~/shared/design-system/primitives";
import { appUrl } from "~/shared/http/base-path";
import { formatCallSchedule } from "~/shared/time-format/call-moment";
import { Download } from "lucide-react";
import { type ReactNode, useEffect } from "react";
import { useSubmit } from "react-router";

import { canonicalZoneOf } from "~/bounded-contexts/programs/check-in-forms/public/own-check-in-form";
import type {
  SentCheckInFormFileView,
  SentCheckInFormView,
} from "~/bounded-contexts/programs/check-in-forms/public/own-sent-check-in-forms";
import {
  checkInFormAttachmentPath,
  coachCheckInFormOpeningPath,
} from "~/bounded-contexts/programs/check-in-forms/public/paths";
import { SentFormContent } from "~/bounded-contexts/programs/check-in-forms/ui/shared/sent-form/sent-form-content";
import type { SentFormLayout } from "~/bounded-contexts/programs/check-in-forms/ui/shared/sent-form/sent-form-section";

import { COACH_SENT_FORM_COPY } from "./coach-sent-form-copy";
import { PainReportedFlag } from "./pain-reported-flag";

const COPY = COACH_SENT_FORM_COPY;

type Presentation = "page" | "panel";

type CoachSentFormReadingProps = {
  client: { clientId: string; firstName: string };
  form: { formId: string } & SentCheckInFormView;
  presentation: Presentation;
};

const LAYOUTS: Record<Presentation, Required<SentFormLayout>> = {
  page: { density: "default", headingLevel: "h2" },
  panel: { density: "compact", headingLevel: "h3" },
};

const RATINGS_CLASSES: Record<Presentation, string> = {
  page: "grid grid-cols-2 gap-3 @3xl:grid-cols-4",
  panel: "grid grid-cols-2 gap-3",
};

/** Every photo is stored as a JPEG, whatever kind of file she named. */
function downloadNameOf(file: SentCheckInFormFileView): string {
  if (file.kind === "pdf" || /\.jpe?g$/i.test(file.name)) {
    return file.name;
  }

  return `${file.name.replace(/\.(png|webp)$/i, "")}.jpg`;
}

/** The link names the file because the server serves a photo without its name. */
function FileDownload({ file }: { file: SentCheckInFormFileView }) {
  return (
    <a
      aria-label={COPY.download(file.name)}
      className={buttonVariants({
        className: "z-10",
        size: "icon-sm",
        variant: "ghost",
      })}
      download={downloadNameOf(file)}
      href={appUrl(checkInFormAttachmentPath(file.id))}
    >
      <Download aria-hidden="true" />
    </a>
  );
}

/** Tells the server the coach has a sent form open; a reader with no form yet passes null. */
export function useReportOpening(clientId: string, formId: string | null) {
  const submit = useSubmit();

  useEffect(() => {
    if (formId === null) return;
    const action = coachCheckInFormOpeningPath({ clientId, formId });

    void submit(null, {
      action,
      fetcherKey: action,
      method: "post",
      navigate: false,
    });
  }, [clientId, formId, submit]);
}

export function useCoachSentMoment(sentAt: string): string {
  const timeZone = canonicalZoneOf(useCalendarDayTimeZone());

  return COPY.sentOn(formatCallSchedule(new Date(sentAt), timeZone));
}

export function CoachSentFormReading({
  client,
  form,
  presentation,
}: CoachSentFormReadingProps): ReactNode {
  const layout = LAYOUTS[presentation];

  return (
    <div className="@container">
      <SentFormContent
        {...layout}
        fileAction={(file) => <FileDownload file={file} />}
        form={form}
        lead={<PainReportedFlag {...layout} answers={form.answers} />}
        ratingsClassName={RATINGS_CLASSES[presentation]}
        wording={{
          feelingsTitle: COPY.feelingsTitle,
          photosPrivacy: COPY.photosPrivacy(client.firstName),
        }}
      />
    </div>
  );
}
