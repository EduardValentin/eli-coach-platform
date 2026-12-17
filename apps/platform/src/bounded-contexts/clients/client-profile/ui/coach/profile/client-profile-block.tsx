import { PhoneLink, useCalendarDayTimeZone } from "~/shared/design-system/lib";
import {
  PortalWidget,
  Reading,
  WidgetLink,
} from "~/shared/design-system/portal";
import { UserRound } from "lucide-react";
import { useState, type ReactNode } from "react";

import { findCountry } from "~/shared/contact/countries";
import {
  formatAgeForCard,
  labelForGender,
} from "~/bounded-contexts/scheduling/assessment-calls/ui/shared/visitor-profile-display";
import type { ClientProfileView } from "~/bounded-contexts/clients/client-profile/public/client-profile";
import { coachClientProfilePath } from "~/bounded-contexts/clients/clients/public/paths";

type ClientProfileBlockProps = {
  clientId: string;
  profile: ClientProfileView;
};

type ProfileReadingId = "age" | "gender" | "country" | "phone";

type ProfileReading = {
  id: ProfileReadingId;
  label: string;
};

const PROFILE_READINGS: readonly ProfileReading[] = [
  { id: "age", label: "Age" },
  { id: "gender", label: "Gender" },
  { id: "country", label: "Country" },
  { id: "phone", label: "Phone" },
];

export function ClientProfileBlock({
  clientId,
  profile,
}: ClientProfileBlockProps) {
  const timeZone = useCalendarDayTimeZone();
  const [now] = useState(() => new Date());
  const { identity } = profile;
  const values: Record<ProfileReadingId, ReactNode> = {
    age: formatAgeForCard({
      dateOfBirth: identity.dateOfBirth,
      on: now,
      timeZone,
    }),
    gender: labelForGender(identity.gender),
    country: findCountry(identity.country)?.name ?? identity.country,
    phone: <PhoneLink phone={identity.phone} />,
  };

  return (
    <PortalWidget
      className="mb-8"
      footer={
        <WidgetLink to={coachClientProfilePath(clientId)} trailing="arrow">
          View profile
        </WidgetLink>
      }
      headingId="profile-panel-heading"
      icon={UserRound}
      title="Profile"
    >
      <dl className="grid grid-cols-2 gap-5 sm:grid-cols-4">
        {PROFILE_READINGS.map((reading) => (
          <Reading
            key={reading.id}
            as="dl-item"
            label={reading.label}
            value={values[reading.id]}
          />
        ))}
        <Reading
          as="dl-item"
          className="col-span-full"
          label="Email"
          value={identity.email}
        />
      </dl>
    </PortalWidget>
  );
}
