import { useCalendarDayTimeZone } from "~/shared/design-system/lib";
import { DeadEndPanel } from "~/shared/design-system/layout";
import { buttonVariants } from "~/shared/design-system/primitives";
import { appUrl } from "~/shared/http/base-path";
import { formatCallSchedule } from "~/shared/time-format/call-moment";
import { Download, SearchX } from "lucide-react";
import { useEffect } from "react";
import { Link, useSubmit } from "react-router";

import { coachClientPath } from "~/bounded-contexts/clients/public/paths";
import { ClientPageHeader } from "~/bounded-contexts/clients/clients/ui/shared/client-page-header";
import type { ClientSentCheckInFormView } from "~/bounded-contexts/programs/check-in-forms/public/client-check-in-forms";
import { canonicalZoneOf } from "~/bounded-contexts/programs/check-in-forms/public/own-check-in-form";
import type { SentCheckInFormFileView } from "~/bounded-contexts/programs/check-in-forms/public/own-sent-check-in-forms";
import {
  checkInFormAttachmentPath,
  coachCheckInFormOpeningPath,
} from "~/bounded-contexts/programs/check-in-forms/public/paths";
import { SentFormContent } from "~/bounded-contexts/programs/check-in-forms/ui/shared/sent-form/sent-form-content";

import { COACH_CHECK_IN_FORM_COPY } from "./coach-check-in-form-copy";
import { PainReportedFlag } from "./pain-reported-flag";

const COPY = COACH_CHECK_IN_FORM_COPY.form;

type CoachCheckInFormProps = {
  client: { clientId: string; firstName: string; name: string };
  formId: string;
  view: ClientSentCheckInFormView;
};

type SentCheckInFormProps = Omit<CoachCheckInFormProps, "view"> & {
  form: Extract<ClientSentCheckInFormView, { state: "form" }>;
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

function CheckInFormNotFound({ clientId }: { clientId: string }) {
  return (
    <div className="w-full">
      <DeadEndPanel
        action={
          <Link
            className={buttonVariants({ size: "sm", variant: "primary" })}
            to={coachClientPath(clientId)}
          >
            {COPY.notFound.link}
          </Link>
        }
        description={COPY.notFound.description}
        icon={<SearchX aria-hidden="true" size={36} />}
        title={COPY.notFound.title}
      />
    </div>
  );
}

function useReportOpening(clientId: string, formId: string) {
  const submit = useSubmit();

  useEffect(() => {
    const action = coachCheckInFormOpeningPath({ clientId, formId });

    void submit(null, {
      action,
      fetcherKey: action,
      method: "post",
      navigate: false,
    });
  }, [clientId, formId, submit]);
}

function SentCheckInForm({ client, formId, form }: SentCheckInFormProps) {
  const timeZone = canonicalZoneOf(useCalendarDayTimeZone());
  useReportOpening(client.clientId, formId);

  return (
    <div className="w-full pb-12">
      <ClientPageHeader
        client={client}
        subtitle={COPY.sentOn(
          formatCallSchedule(new Date(form.sentAt), timeZone),
        )}
        title={COPY.title}
      />
      <div className="@container">
        <SentFormContent
          fileAction={(file) => <FileDownload file={file} />}
          form={form}
          lead={<PainReportedFlag answers={form.answers} />}
          ratingsClassName="grid grid-cols-2 gap-3 @3xl:grid-cols-4"
          wording={{
            feelingsTitle: COPY.feelingsTitle,
            photosPrivacy: COPY.photosPrivacy(client.firstName),
          }}
        />
      </div>
    </div>
  );
}

export function CoachCheckInForm({
  client,
  formId,
  view,
}: CoachCheckInFormProps) {
  if (view.state === "not-found") {
    return <CheckInFormNotFound clientId={client.clientId} />;
  }

  return <SentCheckInForm client={client} form={view} formId={formId} />;
}
