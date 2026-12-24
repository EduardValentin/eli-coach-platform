import { buttonVariants } from "~/shared/design-system/primitives";
import { useCalendarDayTimeZone } from "~/shared/design-system/lib";
import {
  EmptyState,
  PortalBackLink,
  PortalPageHeader,
} from "~/shared/design-system/portal";
import { SearchX } from "lucide-react";
import { Link } from "react-router";

import { canonicalZoneOf } from "~/bounded-contexts/programs/check-in-forms/public/own-check-in-form";
import type { OwnSentCheckInFormView } from "~/bounded-contexts/programs/check-in-forms/public/own-sent-check-in-forms";
import { CLIENT_SENT_CHECK_IN_FORMS_PATH } from "~/bounded-contexts/programs/check-in-forms/public/paths";
import { SentFormContent } from "~/bounded-contexts/programs/check-in-forms/ui/shared/sent-form/sent-form-content";
import { formatCallSchedule } from "~/shared/time-format/call-moment";

import { CHECK_IN_FORM_COPY } from "../check-in-form-copy";

const COPY = CHECK_IN_FORM_COPY.sentForm;

function SentFormNotFound() {
  return (
    <div>
      <PortalPageHeader title={COPY.title} />
      <EmptyState
        action={
          <Link
            className={buttonVariants({ size: "sm" })}
            to={CLIENT_SENT_CHECK_IN_FORMS_PATH}
          >
            {COPY.notFound.link}
          </Link>
        }
        description={COPY.notFound.description}
        icon={SearchX}
        title={COPY.notFound.title}
      />
    </div>
  );
}

export function SentCheckInFormScreen({
  view,
}: {
  view: OwnSentCheckInFormView;
}) {
  const timeZone = canonicalZoneOf(useCalendarDayTimeZone());

  if (view.state === "not-found") return <SentFormNotFound />;

  return (
    <div>
      <PortalBackLink to={CLIENT_SENT_CHECK_IN_FORMS_PATH}>
        {COPY.back}
      </PortalBackLink>
      <PortalPageHeader
        subtitle={COPY.sentOn(
          formatCallSchedule(new Date(view.sentAt), timeZone),
        )}
        title={COPY.title}
      />
      <SentFormContent
        form={view}
        ratingsClassName="grid grid-cols-2 gap-3 lg:grid-cols-4"
        wording={{
          feelingsTitle: COPY.feelingsTitle,
          photosPrivacy: CHECK_IN_FORM_COPY.logPages.lightbox.description,
        }}
      />
    </div>
  );
}
