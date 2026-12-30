import {
  measureUnitLabel,
  measureUnitsOf,
  toDisplayMeasure,
  type MeasureUnits,
  type UnitPreferenceSnapshot,
} from "~/bounded-contexts/clients/client-profile/domain/client-settings";
import { ABSENT_VALUE } from "~/shared/design-system/lib";
import {
  Reading,
  SettingsBody,
  SettingsSection,
} from "~/shared/design-system/portal";
import { ShieldCheck } from "lucide-react";

import { labelForGender } from "~/bounded-contexts/scheduling/assessment-calls/ui/shared/visitor-profile-display";
import type { OwnClientProfileView } from "~/bounded-contexts/clients/client-profile/public/own-client-profile";
import {
  CLIENT_LEVEL_LABELS,
  CYCLE_MODE_LABELS,
} from "~/bounded-contexts/clients/client-profile/ui/shared/profile/profile-fields";
import {
  allergenNamesOf,
  clientAllergensText,
} from "~/bounded-contexts/clients/client-profile/ui/shared/allergens/client-allergens-text";

type CoachFactsSectionProps = {
  profile: OwnClientProfileView & {
    coaching: NonNullable<OwnClientProfileView["coaching"]>;
  };
  unitPreference: UnitPreferenceSnapshot;
};

function goalWeightOf(goalWeightKg: number | null, units: MeasureUnits) {
  return goalWeightKg === null
    ? ABSENT_VALUE
    : `${toDisplayMeasure("weight", goalWeightKg, units)} ${measureUnitLabel("weight", units)}`;
}

export function CoachFactsSection({
  profile,
  unitPreference,
}: CoachFactsSectionProps) {
  const units = measureUnitsOf(unitPreference);
  const { coaching } = profile;
  const { gender } = profile.identity;

  return (
    <SettingsSection
      description="Mention a change at your next check-in."
      headingId="coach-facts-heading"
      icon={ShieldCheck}
      title="Your coach keeps these up to date"
    >
      <SettingsBody>
        <dl className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <Reading as="dl-item" label="Gender" value={labelForGender(gender)} />
          <Reading
            as="dl-item"
            label="Level"
            value={CLIENT_LEVEL_LABELS[coaching.level]}
          />
          <Reading
            as="dl-item"
            label="Primary goal"
            value={coaching.primaryGoal ?? ABSENT_VALUE}
          />
          <Reading
            as="dl-item"
            label="Goal weight"
            value={goalWeightOf(coaching.goalWeightKg, units)}
          />
          <Reading
            as="dl-item"
            label="Lifestyle activity level"
            value={coaching.activityLevel ?? ABSENT_VALUE}
          />
          {gender !== "male" && (
            <Reading
              as="dl-item"
              label="Cycle mode"
              value={CYCLE_MODE_LABELS[coaching.cycleMode]}
            />
          )}
          <Reading
            as="dl-item"
            className="sm:col-span-2"
            label="Dietary restrictions"
            value={coaching.dietaryRestrictions}
          />
          <Reading
            as="dl-item"
            className="sm:col-span-2 break-words"
            label="Food allergens"
            value={clientAllergensText(allergenNamesOf(coaching.allergens))}
          />
        </dl>
      </SettingsBody>
    </SettingsSection>
  );
}
