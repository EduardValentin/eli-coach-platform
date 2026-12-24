import { DeadEndPanel } from "~/shared/design-system/layout";
import { buttonVariants } from "~/shared/design-system/primitives";
import { SearchX } from "lucide-react";
import { Link } from "react-router";

import { coachClientPath } from "~/bounded-contexts/clients/public/paths";
import { ClientPageHeader } from "~/bounded-contexts/clients/clients/ui/shared/client-page-header";
import type { ClientSentCheckInFormView } from "~/bounded-contexts/programs/check-in-forms/public/client-check-in-forms";
import {
  CoachSentFormReading,
  useCoachSentMoment,
  useReportOpening,
} from "~/bounded-contexts/programs/check-in-forms/ui/shared/coach-sent-form/coach-sent-form-reading";

import { COACH_CHECK_IN_FORM_COPY } from "./coach-check-in-form-copy";

const COPY = COACH_CHECK_IN_FORM_COPY.form;

type CoachCheckInFormProps = {
  client: { clientId: string; firstName: string; name: string };
  formId: string;
  view: ClientSentCheckInFormView;
};

type SentCheckInFormProps = Omit<CoachCheckInFormProps, "view"> & {
  form: Extract<ClientSentCheckInFormView, { state: "form" }>;
};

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

function SentCheckInForm({ client, formId, form }: SentCheckInFormProps) {
  const sentMoment = useCoachSentMoment(form.sentAt);
  useReportOpening(client.clientId, formId);

  return (
    <div className="w-full pb-12">
      <ClientPageHeader
        client={client}
        subtitle={sentMoment}
        title={COPY.title}
      />
      <CoachSentFormReading
        client={client}
        form={{ ...form, formId }}
        presentation="page"
      />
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
