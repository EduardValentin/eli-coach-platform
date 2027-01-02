import { zodResolver } from "@hookform/resolvers/zod";
import { clientAllergensNamed } from "~/bounded-contexts/clients/client-profile/domain/client-profile";
import {
  CANONICAL_MEASURE_UNITS,
  type MeasureUnits,
} from "~/bounded-contexts/clients/client-profile/domain/client-settings";
import { SettingsBody, SettingsSection } from "~/shared/design-system/portal";
import { toast } from "~/shared/design-system/toast";
import { Dumbbell, Lock } from "lucide-react";
import { useRef } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { possessivePronoun } from "~/bounded-contexts/clients/client-profile/public/client-pronouns";
import {
  clientProfileProblemsAnswerSchema,
  clientProfileSavedAnswerSchema,
  coachProfileRequestSchema,
  type ClientProfileView,
} from "~/bounded-contexts/clients/client-profile/public/client-profile";
import { coachClientProfileApiPath } from "~/bounded-contexts/clients/client-profile/public/paths";
import { UNFINISHED_ALLERGEN_PROBLEM } from "~/bounded-contexts/clients/client-profile/ui/shared/allergens/allergen-vocabulary";
import { allergenNamesOf } from "~/bounded-contexts/clients/client-profile/ui/shared/allergens/client-allergens-text";
import { ProfileFieldRows } from "~/bounded-contexts/clients/client-profile/ui/shared/profile/profile-field-control";
import {
  canonicalMeasure,
  COACHING_FIELDS,
  lengthProblemMessage,
  measureValue,
  outOfRangeMessage,
  presentProblems,
  profileFieldsSchema,
  requiredMessage,
  SHARED_FACT_FIELDS,
  sharedFactProblemMessages,
  sharedFactsOf,
  sharedFactValues,
  type FactProblemMessage,
  type ProfileField,
  type SharedFactValues,
} from "~/bounded-contexts/clients/client-profile/ui/shared/profile/profile-fields";
import {
  PROFILE_SAVE_TOASTS,
  ProfileFormSection,
} from "~/bounded-contexts/clients/client-profile/ui/shared/profile/profile-form-section";
import { useProfileSectionSave } from "~/bounded-contexts/clients/client-profile/ui/shared/profile/use-profile-section-save";

import {
  ClientAllergensField,
  type ClientAllergensValues,
} from "./client-allergens-field";
import { CycleModeInfo } from "./cycle-mode-info";
import { useFoodAllergensArrival } from "./use-food-allergens-arrival";

type CoachingSectionProps = {
  clientId: string;
  profile: ClientProfileView;
};

type CoachingFactsView = NonNullable<ClientProfileView["coaching"]>;

type CoachingFormProps = {
  clientId: string;
  profile: ClientProfileView & { coaching: CoachingFactsView };
};

type CoachingFieldValues = SharedFactValues & {
  level: string;
  primaryGoal: string;
  goalWeight: string;
  activityLevel: string;
  cycleMode: string;
  dietaryRestrictions: string;
  coachNotes: string;
};

type CoachingValues = CoachingFieldValues & ClientAllergensValues;

type CoachingField = ProfileField & { id: keyof CoachingFieldValues };

type CoachingProblems = Parameters<typeof sharedFactProblemMessages>[0];

const HEADING_ID = "client-profile-coaching-heading";

const COACH_ONLY_FIELDS = [
  COACHING_FIELDS.level,
  COACHING_FIELDS.primaryGoal,
  COACHING_FIELDS.goalWeight,
  COACHING_FIELDS.activityLevel,
] as const;

const NOTES_FIELDS = [COACHING_FIELDS.coachNotes] as const;

const allergensEntrySchema = z
  .object({
    allergens: z.array(z.string()).nullable(),
    allergenText: z.string(),
  })
  .superRefine(({ allergenText }, context) => {
    if (allergenText.trim() !== "") {
      context.addIssue({
        code: "custom",
        message: UNFINISHED_ALLERGEN_PROBLEM,
        path: ["allergens"],
      });
    }
  }) satisfies z.ZodType<ClientAllergensValues>;

const COACHING_ADORNMENTS = {
  cycleMode: <CycleModeInfo />,
  coachNotes: (
    <Lock aria-hidden="true" className="text-text-secondary" size={14} />
  ),
};

function showsCycleMode(profile: ClientProfileView): boolean {
  return profile.identity.gender !== "male";
}

function factFieldsFor(profile: ClientProfileView): CoachingField[] {
  const cycleFields = showsCycleMode(profile)
    ? [COACHING_FIELDS.cycleMode]
    : [];

  return [
    ...SHARED_FACT_FIELDS,
    ...COACH_ONLY_FIELDS,
    ...cycleFields,
    COACHING_FIELDS.dietaryRestrictions,
  ];
}

function coachingValues(
  profile: CoachingFormProps["profile"],
  units: MeasureUnits,
): CoachingValues {
  const { coaching } = profile;

  return {
    ...sharedFactValues(coaching, units),
    level: coaching.level,
    primaryGoal: coaching.primaryGoal ?? "",
    goalWeight: measureValue("weight", coaching.goalWeightKg, units),
    activityLevel: coaching.activityLevel ?? "",
    cycleMode: coaching.cycleMode,
    dietaryRestrictions: coaching.dietaryRestrictions,
    coachNotes: profile.coachNotes ?? "",
    allergens: allergenNamesOf(coaching.allergens),
    allergenText: "",
  };
}

function withStoredCycleMode(
  values: CoachingValues,
  profile: CoachingFormProps["profile"],
): CoachingValues {
  return showsCycleMode(profile)
    ? values
    : { ...values, cycleMode: profile.coaching.cycleMode };
}

function withListedAllergensFirst(values: CoachingValues): CoachingValues {
  return {
    ...values,
    allergens: allergenNamesOf(
      values.allergens && clientAllergensNamed(values.allergens),
    ),
  };
}

function coachingOf(values: CoachingValues, units: MeasureUnits) {
  return {
    coaching: {
      ...sharedFactsOf(values, units),
      level: values.level,
      primaryGoal: values.primaryGoal || null,
      goalWeightKg: canonicalMeasure("weight", values.goalWeight, units),
      activityLevel: values.activityLevel || null,
      cycleMode: values.cycleMode,
      dietaryRestrictions: values.dietaryRestrictions.trim(),
      allergens: values.allergens,
    },
    coachNotes: values.coachNotes.trim() || null,
  };
}

function coachingProblemMessages(
  problems: CoachingProblems,
  units: MeasureUnits,
): FactProblemMessage<CoachingValues>[] {
  return [
    ...sharedFactProblemMessages(problems, units),
    ...presentProblems<CoachingValues>([
      problems.primaryGoal
        ? {
            field: "primaryGoal",
            message: requiredMessage(COACHING_FIELDS.primaryGoal),
          }
        : null,
      problems.goalWeightKg
        ? {
            field: "goalWeight",
            message: outOfRangeMessage(COACHING_FIELDS.goalWeight, units),
          }
        : null,
      problems.dietaryRestrictions
        ? {
            field: "dietaryRestrictions",
            message: requiredMessage(COACHING_FIELDS.dietaryRestrictions),
          }
        : null,
      problems.coachNotes
        ? {
            field: "coachNotes",
            message: lengthProblemMessage(COACHING_FIELDS.coachNotes.maxLength),
          }
        : null,
    ]),
  ];
}

function CoachingForm({ clientId, profile }: CoachingFormProps) {
  const units = CANONICAL_MEASURE_UNITS;
  const factFields = factFieldsFor(profile);
  const form = useForm<CoachingValues>({
    defaultValues: coachingValues(profile, units),
    resolver: zodResolver(
      profileFieldsSchema<CoachingFieldValues>(
        [...factFields, ...NOTES_FIELDS],
        units,
      ).and(allergensEntrySchema),
    ),
  });
  const { save, saving } = useProfileSectionSave({
    endpoint: {
      action: coachClientProfileApiPath(clientId),
      problemsAnswer: clientProfileProblemsAnswerSchema,
      savedAnswer: clientProfileSavedAnswerSchema,
    },
    form,
    problemMessagesOf: (problems) => coachingProblemMessages(problems, units),
  });
  const possessive = possessivePronoun(profile.identity.gender);

  const submit = form.handleSubmit((entered) => {
    const values = withStoredCycleMode(entered, profile);
    const request = coachProfileRequestSchema.safeParse(
      coachingOf(values, units),
    );

    if (!request.success) {
      toast.error(PROFILE_SAVE_TOASTS.unsaved);
      return;
    }

    save(withListedAllergensFirst(values), request.data);
  });

  return (
    <ProfileFormSection
      heading={{
        description: `What ${possessive.lower} program is built from.`,
        icon: Dumbbell,
        id: HEADING_ID,
        title: "Coaching",
      }}
      submission={{ changed: form.formState.isDirty, onSubmit: submit, saving }}
    >
      <ProfileFieldRows
        adornments={COACHING_ADORNMENTS}
        control={form.control}
        fields={factFields}
        units={units}
      />
      <ClientAllergensField form={form} gender={profile.identity.gender} />
      <ProfileFieldRows
        adornments={COACHING_ADORNMENTS}
        control={form.control}
        fields={NOTES_FIELDS}
        units={units}
      />
    </ProfileFormSection>
  );
}

function CoachingUnavailable({
  gender,
}: Pick<ClientProfileView["identity"], "gender">) {
  const heading = useRef<HTMLHeadingElement>(null);
  useFoodAllergensArrival(heading);

  return (
    <SettingsSection
      headingId={HEADING_ID}
      headingRef={heading}
      icon={Dumbbell}
      title="Coaching"
    >
      <SettingsBody>
        <p className="text-sm text-text-secondary">
          These fill in once {possessivePronoun(gender).lower} answers are
          approved.
        </p>
      </SettingsBody>
    </SettingsSection>
  );
}

export function CoachingSection({ clientId, profile }: CoachingSectionProps) {
  const { coaching } = profile;

  if (coaching) {
    return (
      <CoachingForm clientId={clientId} profile={{ ...profile, coaching }} />
    );
  }

  return <CoachingUnavailable gender={profile.identity.gender} />;
}
